#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, symbol_short, Address, Env,
};

// Testnet deployment from addresses.json and tokens.json. No runtime overrides.
const USDC: &str = "CB3TLW74NBIOT3BUWOZ3TUM6RFDF6A4GVIRUQRQZABG5KPOUL4JJOV2F";
const XLM: &str = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const ROUTER: &str = "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD";

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Status {
    Open,
    Paid,
    Cancelled,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Invoice {
    pub receiver: Address,
    pub token: Address,
    pub amount: i128,
    pub expiry: u64,
    pub status: Status,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    Missing = 1,
    UnsupportedToken = 2,
    InvalidAmount = 3,
    Expired = 4,
    Closed = 5,
    Overflow = 6,
    LimitExceeded = 7,
    SelfPayment = 8,
    SettlementMismatch = 9,
    SwapFailed = 10,
}

#[contractevent]
pub struct Created {
    #[topic]
    pub id: u64,
    pub invoice: Invoice,
}

#[contractevent]
pub struct Cancelled {
    #[topic]
    pub id: u64,
}

#[contract]
pub struct Invoices;

fn save(env: &Env, id: u64, invoice: &Invoice) {
    // Persistent rows can be restored after archival. The instance holds the
    // counter, so restoring old invoices can never cause ID reuse.
    let store = env.storage();
    let ttl = store.max_ttl().min(90 * 17_280);
    store.persistent().set(&id, invoice);
    store.persistent().extend_ttl(&id, ttl / 2, ttl);
    store.instance().extend_ttl(ttl / 2, ttl);
}

fn open(env: &Env, id: u64) -> Result<Invoice, Error> {
    let invoice = Invoices::get_invoice(env.clone(), id)?;
    if invoice.status != Status::Open {
        return Err(Error::Closed);
    }
    if invoice.expiry <= env.ledger().timestamp() {
        return Err(Error::Expired);
    }
    Ok(invoice)
}

#[contractimpl]
impl Invoices {
    /// Amount is in base units. Expiry is an exclusive Unix timestamp.
    pub fn create_invoice(
        env: Env,
        receiver: Address,
        token: Address,
        amount: i128,
        expiry: u64,
    ) -> Result<u64, Error> {
        receiver.require_auth();
        if token != Address::from_str(&env, USDC) {
            return Err(Error::UnsupportedToken);
        }
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if expiry <= env.ledger().timestamp() {
            return Err(Error::Expired);
        }
        let key = symbol_short!("last_id");
        let last: u64 = env.storage().instance().get(&key).unwrap_or(0);
        let id = last.checked_add(1).ok_or(Error::Overflow)?;
        env.storage().instance().set(&key, &id);
        let invoice = Invoice {
            receiver,
            token,
            amount,
            expiry,
            status: Status::Open,
        };
        save(&env, id, &invoice);
        Created { id, invoice }.publish(&env);
        Ok(id)
    }

    pub fn get_invoice(env: Env, id: u64) -> Result<Invoice, Error> {
        env.storage().persistent().get(&id).ok_or(Error::Missing)
    }

    pub fn cancel(env: Env, id: u64) -> Result<(), Error> {
        let mut invoice = open(&env, id)?;
        invoice.receiver.require_auth();
        invoice.status = Status::Cancelled;
        save(&env, id, &invoice);
        Cancelled { id }.publish(&env);
        Ok(())
    }
}

#[contractevent]
pub struct Paid {
    #[topic]
    pub id: u64,
    pub payer: Address,
    pub receiver: Address,
    pub token_in: Address,
    pub spent: i128,
    pub delivered: i128,
}

#[contractimpl]
impl Invoices {
    /// Returns the actual input spent, excluding network fees.
    pub fn pay(
        env: Env,
        id: u64,
        payer: Address,
        token_in: Address,
        max_in: i128,
    ) -> Result<i128, Error> {
        let mut invoice = open(&env, id)?;
        payer.require_auth();
        if payer == invoice.receiver {
            return Err(Error::SelfPayment);
        }
        if max_in <= 0 {
            return Err(Error::InvalidAmount);
        }
        if token_in != invoice.token && token_in != Address::from_str(&env, XLM) {
            return Err(Error::UnsupportedToken);
        }

        let output = soroban_sdk::token::TokenClient::new(&env, &invoice.token);
        let before = output.balance(&invoice.receiver);
        let input = soroban_sdk::token::TokenClient::new(&env, &token_in);
        let available = input.balance(&payer);
        let spent = if token_in == invoice.token {
            if max_in < invoice.amount {
                return Err(Error::LimitExceeded);
            }
            invoice.amount
        } else {
            swap(&env, &invoice, &payer, &token_in, max_in)?
        };

        output.transfer(&payer, &invoice.receiver, &invoice.amount);
        if before.checked_add(invoice.amount) != Some(output.balance(&invoice.receiver))
            || available.checked_sub(spent) != Some(input.balance(&payer))
        {
            return Err(Error::SettlementMismatch);
        }
        invoice.status = Status::Paid;
        save(&env, id, &invoice);
        Paid {
            id,
            payer,
            receiver: invoice.receiver,
            token_in,
            spent,
            delivered: invoice.amount,
        }
        .publish(&env);
        Ok(spent)
    }
}

// Soroswap debits and credits the same address. Verify the swap increased
// the payer's USDC before forwarding it so pre-existing USDC cannot mask a shortfall.
fn swap(
    env: &Env,
    invoice: &Invoice,
    payer: &Address,
    token_in: &Address,
    max_in: i128,
) -> Result<i128, Error> {
    use soroban_sdk::{vec, IntoVal, Symbol, Vec};
    let output = soroban_sdk::token::TokenClient::new(env, &invoice.token);
    let before = output.balance(payer);
    let path = vec![env, token_in.clone(), invoice.token.clone()];
    let amounts = env
        .try_invoke_contract::<Vec<i128>, soroban_sdk::Error>(
            &Address::from_str(env, ROUTER),
            &Symbol::new(env, "swap_tokens_for_exact_tokens"),
            (invoice.amount, max_in, path, payer.clone(), invoice.expiry).into_val(env),
        )
        .map_err(|_| Error::SwapFailed)?
        .map_err(|_| Error::SettlementMismatch)?;
    let spent = amounts.first().ok_or(Error::SettlementMismatch)?;
    if spent <= 0
        || spent > max_in
        || amounts.len() != 2
        || amounts.last() != Some(invoice.amount)
        || before.checked_add(invoice.amount) != Some(output.balance(payer))
    {
        return Err(Error::SettlementMismatch);
    }
    Ok(spent)
}

#[cfg(test)]
mod test;
