"""
Web3.py bridge to Hardhat LoanManager.sol contract.
Reads deployed address + ABI from shared/contract_artifact.json.
Surfaces clean Solidity revert reasons for UI and demo invalid-action tests.
"""

import json
import re
from typing import Any, Optional
from web3 import Web3
from web3.exceptions import ContractLogicError

from .config import HARDHAT_RPC_URL, SHARED_ARTIFACT_PATH


def _extract_revert_reason(exc: Exception) -> str:
    msg = str(exc)
    # Match common Solidity revert formatting from Hardhat / web3.py v7
    for pattern in (
        r"reverted with reason string ['\"]([^'\"]+)['\"]",
        r"execution reverted: ([^\n'\"]+)",
        r"reason:\s*['\"]([^'\"]+)['\"]",
    ):
        match = re.search(pattern, msg, flags=re.IGNORECASE)
        if match:
            return match.group(1).strip()
    if isinstance(exc, ContractLogicError) and exc.message:
        return exc.message
    return msg


class BlockchainClient:
    def __init__(self) -> None:
        self.w3 = Web3(Web3.HTTPProvider(HARDHAT_RPC_URL, request_kwargs={"timeout": 3}))

    def _load_artifact(self) -> Optional[dict[str, Any]]:
        if not SHARED_ARTIFACT_PATH.exists():
            return None
        try:
            return json.loads(SHARED_ARTIFACT_PATH.read_text())
        except Exception:
            return None

    def get_status(self) -> dict[str, Any]:
        artifact = self._load_artifact()
        try:
            connected = self.w3.is_connected()
            block_num = self.w3.eth.block_number if connected else None
            chain_id = self.w3.eth.chain_id if connected else None
        except Exception:
            connected = False
            block_num = None
            chain_id = None

        return {
            "connected": bool(connected and artifact is not None),
            "rpc_connected": bool(connected),
            "contract_deployed": artifact is not None,
            "contract_address": artifact.get("contractAddress") if artifact else None,
            "chain_id": chain_id,
            "block_number": block_num,
            "accounts": artifact.get("accounts", {}) if artifact else {},
        }

    def _get_contract(self):
        artifact = self._load_artifact()
        if not artifact:
            raise RuntimeError("Smart contract artifact not found. Run deploy script first.")
        if not self.w3.is_connected():
            raise RuntimeError(f"Hardhat node is not reachable at {HARDHAT_RPC_URL}")
        return (
            self.w3.eth.contract(
                address=Web3.to_checksum_address(artifact["contractAddress"]),
                abi=artifact["abi"],
            ),
            artifact,
        )

    def get_default_accounts(self) -> dict[str, str]:
        artifact = self._load_artifact()
        if artifact and "accounts" in artifact:
            return artifact["accounts"]
        if self.w3.is_connected() and len(self.w3.eth.accounts) >= 4:
            accs = self.w3.eth.accounts
            return {
                "admin": accs[0],
                "lender": accs[1],
                "borrower": accs[2],
                "auditor": accs[3],
            }
        return {
            "admin": "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
            "lender": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
            "borrower": "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
            "auditor": "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
        }

    def _resolve_sender(self, preferred_addr: str, role_fallback: str) -> str:
        accounts = self.w3.eth.accounts
        if preferred_addr and preferred_addr in accounts:
            return Web3.to_checksum_address(preferred_addr)
        defaults = self.get_default_accounts()
        return Web3.to_checksum_address(defaults.get(role_fallback, accounts[0]))

    def _send_tx(self, fn, sender: str) -> dict[str, Any]:
        try:
            tx_hash = fn.transact({"from": sender})
            receipt = self.w3.eth.wait_for_transaction_receipt(tx_hash)
            return {
                "tx_hash": receipt.transactionHash.hex(),
                "block_number": receipt.blockNumber,
                "receipt": receipt,
            }
        except Exception as exc:
            raise ValueError(_extract_revert_reason(exc)) from exc

    def apply_loan(self, borrower_addr: str, principal_int: int) -> dict[str, Any]:
        contract, _ = self._get_contract()
        sender = self._resolve_sender(borrower_addr, "borrower")
        res = self._send_tx(contract.functions.applyLoan(int(principal_int)), sender)
        logs = contract.events.LoanApplied().process_receipt(res["receipt"])
        chain_loan_id = int(logs[0]["args"]["loanId"]) if logs else int(contract.functions.loanCount().call())
        return {"chain_loan_id": chain_loan_id, "tx_hash": res["tx_hash"]}

    def approve_loan(self, lender_addr: str, chain_loan_id: int, reason: str) -> str:
        contract, _ = self._get_contract()
        sender = self._resolve_sender(lender_addr, "lender")
        res = self._send_tx(contract.functions.approveLoan(int(chain_loan_id), reason), sender)
        return res["tx_hash"]

    def reject_loan(self, lender_addr: str, chain_loan_id: int, reason: str) -> str:
        contract, _ = self._get_contract()
        sender = self._resolve_sender(lender_addr, "lender")
        res = self._send_tx(contract.functions.rejectLoan(int(chain_loan_id), reason), sender)
        return res["tx_hash"]

    def set_agreement_cid(self, lender_addr: str, chain_loan_id: int, cid: str) -> str:
        contract, _ = self._get_contract()
        sender = self._resolve_sender(lender_addr, "lender")
        res = self._send_tx(contract.functions.setAgreementCid(int(chain_loan_id), cid), sender)
        return res["tx_hash"]

    def disburse(self, lender_addr: str, chain_loan_id: int) -> str:
        contract, _ = self._get_contract()
        sender = self._resolve_sender(lender_addr, "lender")
        res = self._send_tx(contract.functions.disburse(int(chain_loan_id)), sender)
        return res["tx_hash"]

    def repay(self, borrower_addr: str, chain_loan_id: int, amount_int: int) -> str:
        contract, _ = self._get_contract()
        sender = self._resolve_sender(borrower_addr, "borrower")
        res = self._send_tx(contract.functions.repay(int(chain_loan_id), int(amount_int)), sender)
        return res["tx_hash"]

    def get_chain_loan(self, chain_loan_id: int) -> dict[str, Any]:
        contract, _ = self._get_contract()
        loan = contract.functions.getLoan(int(chain_loan_id)).call()
        status_names = ["Applied", "Approved", "Rejected", "Disbursed", "Repaid"]
        return {
            "id": loan[0],
            "borrower": loan[1],
            "principal": loan[2],
            "repaidAmount": loan[3],
            "status": status_names[loan[4]] if loan[4] < len(status_names) else str(loan[4]),
            "agreementCid": loan[5],
            "reason": loan[6],
        }

    def trigger_invalid_action(
        self,
        action: str,
        chain_loan_id: int,
        borrower_addr: str,
        lender_addr: str,
    ) -> dict[str, Any]:
        """Deliberately execute an invalid smart contract call to demonstrate on-chain revert enforcement."""
        contract, _ = self._get_contract()
        lender = self._resolve_sender(lender_addr, "lender")
        borrower = self._resolve_sender(borrower_addr, "borrower")

        try:
            if action == "double_disburse":
                self._send_tx(contract.functions.disburse(int(chain_loan_id)), lender)
            elif action == "disburse_unapproved":
                self._send_tx(contract.functions.disburse(int(chain_loan_id)), lender)
            elif action == "over_repay":
                chain_loan = self.get_chain_loan(chain_loan_id)
                excess = int(chain_loan["principal"]) + 10000
                self._send_tx(contract.functions.repay(int(chain_loan_id), excess), borrower)
            elif action == "borrower_approve":
                self._send_tx(
                    contract.functions.approveLoan(int(chain_loan_id), "Self-approve attempt"),
                    borrower,
                )
            else:
                raise ValueError(f"Unknown invalid action demo type: {action}")
        except ValueError as revert_exc:
            return {
                "reverted": True,
                "action": action,
                "chain_loan_id": chain_loan_id,
                "revert_reason": str(revert_exc),
            }

        return {
            "reverted": False,
            "action": action,
            "chain_loan_id": chain_loan_id,
            "revert_reason": "Unexpectedly succeeded (loan may not be in the prerequisite state for this test).",
        }


blockchain_client = BlockchainClient()
