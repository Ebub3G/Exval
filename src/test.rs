extern crate std;
use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token, vec, IntoVal, String, Symbol, Vec,
};

const UNIT: i128 = 10_000_000;
const AMOUNT: i128 = 500 * UNIT;
const RESERVE: i128 = 10_000 * UNIT;
const EXPIRY: u64 = 1000;

struct Fixture {
    e: Env,
    contract: Address,
    payer: Address,
    receiver: Address,
    usd: Address,
    xlm: Address,
    router: Address,
    pair: Address,
}

impl Fixture {
    fn new() -> Self {
        let e = Env::default();
        e.ledger().set_timestamp(100);
        let xlm = native_xlm(&e);
        e.mock_all_auths();
        let payer = Address::generate(&e);
        let receiver = Address::generate(&e);
        let lp = Address::generate(&e);
        let contract = match std::env::var_os("INVOICE_WASM") {
            Some(path) => e.register(std::fs::read(path).unwrap().as_slice(), ()),
            None => e.register(Invoices, ()),
        };
        let usd = Address::from_str(&e, USDC);
        fund(&e, &xlm, &lp, &payer, &receiver);
        let router = Address::from_str(&e, ROUTER);
        let sym = |name| Symbol::new(&e, name);

        {
            let asset = &usd;
            let code = "USDC";
            e.register_at(
                asset,
                include_bytes!("../target/fixtures/token.wasm").as_slice(),
                (),
            );
            let name = String::from_str(&e, code);
            e.invoke_contract::<()>(
                asset,
                &sym("initialize"),
                (&lp, 7u32, &name, &name).into_val(&e),
            );
            for (who, amount) in [(&lp, RESERVE), (&payer, 2 * AMOUNT), (&receiver, UNIT)] {
                e.invoke_contract::<()>(asset, &sym("mint"), (who, amount).into_val(&e));
            }
        }
        let hash = e
            .deployer()
            .upload_contract_wasm(include_bytes!("../target/fixtures/pair.wasm").as_slice());
        let factory = e.register(
            include_bytes!("../target/fixtures/factory.wasm").as_slice(),
            (),
        );
        e.invoke_contract::<()>(&factory, &sym("initialize"), (&lp, hash).into_val(&e));
        e.register_at(
            &router,
            include_bytes!("../target/fixtures/router.wasm").as_slice(),
            (),
        );
        e.invoke_contract::<()>(&router, &sym("initialize"), (factory,).into_val(&e));
        e.invoke_contract::<(i128, i128, i128)>(
            &router,
            &sym("add_liquidity"),
            (&xlm, &usd, RESERVE, RESERVE, 0i128, 0i128, &lp, EXPIRY).into_val(&e),
        );
        let pair = e.invoke_contract::<Address>(
            &router,
            &sym("router_pair_for"),
            (&xlm, &usd).into_val(&e),
        );
        Self {
            e,
            contract,
            payer,
            receiver,
            usd,
            xlm,
            router,
            pair,
        }
    }

    fn client(&self) -> InvoicesClient<'_> {
        InvoicesClient::new(&self.e, &self.contract)
    }
    fn create(&self, amount: i128) -> u64 {
        self.client()
            .create_invoice(&self.receiver, &self.usd, &amount, &EXPIRY)
    }
    fn quote(&self) -> i128 {
        self.e
            .invoke_contract::<Vec<i128>>(
                &self.router,
                &Symbol::new(&self.e, "router_get_amounts_in"),
                (AMOUNT, vec![&self.e, self.xlm.clone(), self.usd.clone()]).into_val(&self.e),
            )
            .first()
            .unwrap()
    }
    // Each row holds XLM and USDC, including pool reserves and potential custody.
    fn balances(&self) -> [[i128; 2]; 5] {
        [
            &self.payer,
            &self.receiver,
            &self.pair,
            &self.contract,
            &self.router,
        ]
        .map(|who| {
            [&self.xlm, &self.usd].map(|asset| token::TokenClient::new(&self.e, asset).balance(who))
        })
    }
}

#[test]
fn exact_swap_to_separate_receiver() {
    let f = Fixture::new();
    let id = f.create(AMOUNT);
    let quote = f.quote();
    let mut expected = f.balances();
    let spent = f.client().pay(&id, &f.payer, &f.xlm, &(quote + UNIT));
    let auth = f.e.auths();
    assert_eq!(auth.len(), 1);
    assert_eq!(auth[0].0, f.payer);
    assert_eq!(auth[0].1.sub_invocations.len(), 2);
    assert_eq!(spent, quote);
    expected[0][0] -= quote;
    expected[1][1] += AMOUNT;
    expected[2][0] += quote;
    expected[2][1] -= AMOUNT;
    assert_eq!(f.balances(), expected);
    assert_eq!(f.client().get_invoice(&id).status, Status::Paid);
}

impl Fixture {
    fn rejected(&self, id: u64, asset: &Address, max: i128, expected: Error) {
        let before = self.balances();
        let invoice = self.client().get_invoice(&id);
        assert_eq!(
            self.client().try_pay(&id, &self.payer, asset, &max),
            Err(Ok(expected))
        );
        assert_eq!(self.balances(), before);
        assert_eq!(self.client().get_invoice(&id), invoice);
    }
}

#[test]
fn direct_payment_and_double_payment() {
    let f = Fixture::new();
    let id = f.create(AMOUNT);
    assert_eq!(f.e.auths()[0].0, f.receiver);
    f.rejected(id, &f.usd, AMOUNT - 1, Error::LimitExceeded);
    let mut expected = f.balances();
    assert_eq!(
        f.client().pay(&id, &f.payer, &f.usd, &(AMOUNT + UNIT)),
        AMOUNT
    );
    assert_eq!(f.e.auths()[0].0, f.payer);
    expected[0][1] -= AMOUNT;
    expected[1][1] += AMOUNT;
    assert_eq!(f.balances(), expected);
    assert_eq!(f.client().get_invoice(&id).status, Status::Paid);
    f.rejected(id, &f.xlm, 2 * AMOUNT, Error::Closed);
    assert_eq!(f.client().try_cancel(&id), Err(Ok(Error::Closed)));
    assert_eq!(f.balances(), expected);
}

#[test]
fn one_base_unit_below_quote() {
    let f = Fixture::new();
    let id = f.create(AMOUNT);
    let quote = f.quote();
    f.rejected(id, &f.xlm, quote - 1, Error::SwapFailed);
    assert_eq!(f.client().pay(&id, &f.payer, &f.xlm, &quote), quote);
}

#[test]
fn insufficient_liquidity() {
    let f = Fixture::new();
    let id = f.create(RESERVE + 1);
    f.rejected(id, &f.xlm, i128::MAX, Error::SwapFailed);
}

#[test]
fn expired_at_boundary() {
    let f = Fixture::new();
    let id = f.create(AMOUNT);
    f.e.ledger().set_timestamp(EXPIRY);
    f.rejected(id, &f.usd, AMOUNT, Error::Expired);
    assert_eq!(f.client().try_cancel(&id), Err(Ok(Error::Expired)));
    assert_eq!(
        f.client()
            .try_create_invoice(&f.receiver, &f.usd, &AMOUNT, &EXPIRY),
        Err(Ok(Error::Expired))
    );
}

#[test]
fn receiver_only_cancel() {
    let f = Fixture::new();
    let id = f.create(AMOUNT);
    let before = f.balances();
    f.e.mock_auths(&[MockAuth {
        address: &f.payer,
        invoke: &MockAuthInvoke {
            contract: &f.contract,
            fn_name: "cancel",
            args: (id,).into_val(&f.e),
            sub_invokes: &[],
        },
    }]);
    assert!(f.client().try_cancel(&id).is_err());
    assert_eq!(f.client().get_invoice(&id).status, Status::Open);
    assert_eq!(f.balances(), before);
    f.e.mock_all_auths();
    f.client().cancel(&id);
    assert_eq!(f.e.auths()[0].0, f.receiver);
    assert_eq!(f.client().get_invoice(&id).status, Status::Cancelled);
    f.rejected(id, &f.xlm, AMOUNT, Error::Closed);
    assert_eq!(f.client().try_cancel(&id), Err(Ok(Error::Closed)));
    assert_eq!(f.balances(), before);
}

#[test]
fn invalid_amounts_assets_and_self_payment() {
    let f = Fixture::new();
    let before = f.balances();
    let id = f.create(AMOUNT);
    for n in [-1, 0] {
        assert_eq!(
            f.client()
                .try_create_invoice(&f.receiver, &f.usd, &n, &EXPIRY),
            Err(Ok(Error::InvalidAmount))
        );
        f.rejected(id, &f.xlm, n, Error::InvalidAmount);
    }
    assert_eq!(
        f.client()
            .try_create_invoice(&f.receiver, &f.xlm, &AMOUNT, &EXPIRY),
        Err(Ok(Error::UnsupportedToken))
    );
    f.rejected(id, &f.router, AMOUNT, Error::UnsupportedToken);
    assert_eq!(
        f.client().try_pay(&id, &f.receiver, &f.usd, &AMOUNT),
        Err(Ok(Error::SelfPayment))
    );
    assert_eq!(f.balances(), before);
}

#[test]
fn missing_authorization_with_sufficient_funds() {
    let f = Fixture::new();
    let id = f.create(AMOUNT);
    let before = f.balances();
    f.e.set_auths(&[]);
    assert!(f
        .client()
        .try_create_invoice(&f.receiver, &f.usd, &AMOUNT, &EXPIRY)
        .is_err());
    assert!(f.client().try_pay(&id, &f.payer, &f.usd, &AMOUNT).is_err());
    assert_eq!(f.balances(), before);
    assert_eq!(f.client().get_invoice(&id).status, Status::Open);
    f.e.mock_all_auths();
    assert_eq!(f.client().pay(&id, &f.payer, &f.usd, &AMOUNT), AMOUNT);
}

#[test]
fn insufficient_payer_balance() {
    let f = Fixture::new();
    let id = f.create(3 * AMOUNT);
    let before = f.balances();
    assert!(f
        .client()
        .try_pay(&id, &f.payer, &f.usd, &(3 * AMOUNT))
        .is_err());
    assert_eq!(f.balances(), before);
    assert_eq!(f.client().get_invoice(&id).status, Status::Open);
}

// Grant the exact router and pool transfer authorizations but omit the final
// transfer. Replay with that one authorization added to prove the swap path works.
#[test]
fn denied_delivery_rolls_back_swap() {
    let f = Fixture::new();
    let id = f.create(AMOUNT);
    let quote = f.quote();
    let before = f.balances();
    let input = MockAuthInvoke {
        contract: &f.xlm,
        fn_name: "transfer",
        args: (&f.payer, &f.pair, quote).into_val(&f.e),
        sub_invokes: &[],
    };
    let path = vec![&f.e, f.xlm.clone(), f.usd.clone()];
    let swap = MockAuthInvoke {
        contract: &f.router,
        fn_name: "swap_tokens_for_exact_tokens",
        args: (AMOUNT, quote, path, &f.payer, EXPIRY).into_val(&f.e),
        sub_invokes: &[input],
    };
    let delivery = MockAuthInvoke {
        contract: &f.usd,
        fn_name: "transfer",
        args: (&f.payer, &f.receiver, AMOUNT).into_val(&f.e),
        sub_invokes: &[],
    };
    let calls = [swap, delivery];
    for n in [1, 2] {
        f.e.mock_auths(&[MockAuth {
            address: &f.payer,
            invoke: &MockAuthInvoke {
                contract: &f.contract,
                fn_name: "pay",
                args: (id, &f.payer, &f.xlm, quote).into_val(&f.e),
                sub_invokes: &calls[..n],
            },
        }]);
        let result = f.client().try_pay(&id, &f.payer, &f.xlm, &quote);
        if n == 1 {
            assert!(result.is_err());
            assert_ne!(result, Err(Ok(Error::SwapFailed)));
            assert_eq!(f.balances(), before);
            assert_eq!(f.client().get_invoice(&id).status, Status::Open);
        } else {
            assert_eq!(result, Ok(Ok(quote)));
            assert_eq!(f.balances()[1][1], before[1][1] + AMOUNT);
        }
    }
}

#[test]
fn ids_ttl_and_events() {
    use soroban_sdk::testutils::{
        storage::{Instance, Persistent},
        Events,
    };
    let f = Fixture::new();
    let c = f.client();
    let event = || {
        let emitted = f.e.events().all().filter_by_contract(&f.contract);
        assert_eq!(emitted.events().len(), 1);
        emitted.events()[0].clone()
    };
    assert_eq!(c.try_get_invoice(&1), Err(Ok(Error::Missing)));
    let id = f.create(AMOUNT);
    let created = event();
    f.e.as_contract(&f.contract, || {
        let storage = f.e.storage();
        let target = storage.max_ttl().min(90 * 17_280);
        assert!(storage.instance().get_ttl() >= target);
        assert!(storage.persistent().get_ttl(&id) >= target);
    });
    c.cancel(&id);
    let cancelled = event();
    assert_ne!(created, cancelled);
    let second = f.create(AMOUNT);
    assert_eq!(second, id + 1);
    c.pay(&second, &f.payer, &f.usd, &AMOUNT);
    let paid = event();
    assert_ne!(paid, cancelled);
    assert_ne!(paid, created);
    f.e.as_contract(&f.contract, || {
        f.e.storage()
            .instance()
            .set(&symbol_short!("last_id"), &u64::MAX);
    });
    assert_eq!(
        c.try_create_invoice(&f.receiver, &f.usd, &AMOUNT, &EXPIRY),
        Err(Ok(Error::Overflow))
    );
    assert_eq!(c.get_invoice(&id).status, Status::Cancelled);
}
// Create the native Stellar Asset Contract inside the test host. Setting the
// network ID reproduces the testnet XLM address without touching the network.
fn native_xlm(e: &Env) -> Address {
    use soroban_sdk::{xdr::*, Bytes, TryIntoVal};
    let passphrase = Bytes::from_slice(e, b"Test SDF Network ; September 2015");
    e.ledger()
        .set_network_id(e.crypto().sha256(&passphrase).to_array());
    let create = HostFunction::CreateContract(CreateContractArgs {
        contract_id_preimage: ContractIdPreimage::Asset(Asset::Native),
        executable: ContractExecutable::StellarAsset,
    });
    let xlm: Address = e
        .host()
        .invoke_function(create)
        .unwrap()
        .try_into_val(e)
        .unwrap();
    assert_eq!(xlm, Address::from_str(e, XLM));
    xlm
}

fn fund(e: &Env, xlm: &Address, lp: &Address, payer: &Address, receiver: &Address) {
    use soroban_sdk::xdr::*;
    let faucet = Address::from_str(
        e,
        "GBMUM527IMZAZPR2RLEJ73TOTCCLMK5EYUHVOLJ5VM5VISBZTVXDL3SH",
    );
    let account_id = AccountId::try_from(&faucet).unwrap();
    let key = LedgerKey::Account(LedgerKeyAccount {
        account_id: account_id.clone(),
    });
    let entry = LedgerEntry {
        data: LedgerEntryData::Account(AccountEntry {
            account_id,
            balance: 2_000_000_000_000,
            ..Default::default()
        }),
        ..Default::default()
    };
    e.host()
        .add_ledger_entry(&key.into(), &entry.into(), None)
        .unwrap();
    let client = token::TokenClient::new(e, xlm);
    for (to, amount) in [(lp, RESERVE), (payer, 2 * AMOUNT), (receiver, UNIT)] {
        client.transfer(&faucet, to, &amount);
    }
}
