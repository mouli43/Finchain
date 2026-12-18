// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title LoanManager
 * @notice Simulates smart-contract-governed lending lifecycle for FinChain Forge 2K26.
 *         Enforces role checks, state transitions, and repayment invariants on-chain.
 */
contract LoanManager {
    enum LoanStatus {
        Applied,
        Approved,
        Rejected,
        Disbursed,
        Repaid
    }

    struct Loan {
        uint256 id;
        address borrower;
        uint256 principal;
        uint256 repaidAmount;
        LoanStatus status;
        string agreementCid;
        string reason;
        uint256 createdAt;
        uint256 updatedAt;
    }

    address public admin;
    uint256 public loanCount;

    mapping(address => bool) public lenders;
    mapping(uint256 => Loan) private loans;

    event LenderUpdated(address indexed account, bool isLender);
    event LoanApplied(uint256 indexed loanId, address indexed borrower, uint256 principal, uint256 timestamp);
    event LoanApproved(uint256 indexed loanId, address indexed lender, string reason, uint256 timestamp);
    event LoanRejected(uint256 indexed loanId, address indexed lender, string reason, uint256 timestamp);
    event DocumentStored(uint256 indexed loanId, string cid, uint256 timestamp);
    event LoanDisbursed(uint256 indexed loanId, address indexed lender, uint256 principal, uint256 timestamp);
    event LoanRepaid(
        uint256 indexed loanId,
        address indexed payer,
        uint256 amount,
        uint256 totalRepaid,
        LoanStatus newStatus,
        uint256 timestamp
    );

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin can perform this action");
        _;
    }

    modifier onlyLender() {
        require(lenders[msg.sender], "Only lender can approve, reject, or disburse");
        _;
    }

    modifier loanExists(uint256 loanId) {
        require(loanId > 0 && loanId <= loanCount, "Loan does not exist");
        _;
    }

    constructor() {
        admin = msg.sender;
        lenders[msg.sender] = true;
        emit LenderUpdated(msg.sender, true);
    }

    function setLender(address account, bool isLender) external onlyAdmin {
        require(account != address(0), "Invalid lender address");
        lenders[account] = isLender;
        emit LenderUpdated(account, isLender);
    }

    function applyLoan(uint256 principal) external returns (uint256) {
        require(principal > 0, "Principal must be greater than zero");

        loanCount += 1;
        uint256 newId = loanCount;

        loans[newId] = Loan({
            id: newId,
            borrower: msg.sender,
            principal: principal,
            repaidAmount: 0,
            status: LoanStatus.Applied,
            agreementCid: "",
            reason: "",
            createdAt: block.timestamp,
            updatedAt: block.timestamp
        });

        emit LoanApplied(newId, msg.sender, principal, block.timestamp);
        return newId;
    }

    function approveLoan(uint256 loanId, string calldata reason)
        external
        onlyLender
        loanExists(loanId)
    {
        Loan storage loan = loans[loanId];
        require(loan.status == LoanStatus.Applied, "Loan is not in Applied state");
        require(bytes(reason).length > 0, "Approval reason is required");

        loan.status = LoanStatus.Approved;
        loan.reason = reason;
        loan.updatedAt = block.timestamp;

        emit LoanApproved(loanId, msg.sender, reason, block.timestamp);
    }

    function rejectLoan(uint256 loanId, string calldata reason)
        external
        onlyLender
        loanExists(loanId)
    {
        Loan storage loan = loans[loanId];
        require(loan.status == LoanStatus.Applied, "Loan is not in Applied state");
        require(bytes(reason).length > 0, "Rejection reason is required");

        loan.status = LoanStatus.Rejected;
        loan.reason = reason;
        loan.updatedAt = block.timestamp;

        emit LoanRejected(loanId, msg.sender, reason, block.timestamp);
    }

    function setAgreementCid(uint256 loanId, string calldata cid)
        external
        onlyLender
        loanExists(loanId)
    {
        Loan storage loan = loans[loanId];
        require(
            loan.status == LoanStatus.Approved || loan.status == LoanStatus.Disbursed,
            "Agreement CID can only be set for approved or disbursed loans"
        );
        require(bytes(cid).length > 0, "CID cannot be empty");

        loan.agreementCid = cid;
        loan.updatedAt = block.timestamp;

        emit DocumentStored(loanId, cid, block.timestamp);
    }

    function disburse(uint256 loanId) external onlyLender loanExists(loanId) {
        Loan storage loan = loans[loanId];
        if (loan.status == LoanStatus.Disbursed || loan.status == LoanStatus.Repaid) {
            revert("Loan already disbursed");
        }
        require(loan.status == LoanStatus.Approved, "Cannot disburse unapproved loan");

        loan.status = LoanStatus.Disbursed;
        loan.updatedAt = block.timestamp;

        emit LoanDisbursed(loanId, msg.sender, loan.principal, block.timestamp);
    }

    function repay(uint256 loanId, uint256 amount) external loanExists(loanId) {
        Loan storage loan = loans[loanId];
        if (loan.status == LoanStatus.Repaid) {
            revert("Cannot repay a closed loan");
        }
        require(loan.status == LoanStatus.Disbursed, "Cannot repay a non-disbursed loan");
        require(amount > 0, "Repayment amount must be greater than zero");
        require(
            loan.repaidAmount + amount <= loan.principal,
            "Repayment exceeds outstanding balance"
        );

        loan.repaidAmount += amount;
        if (loan.repaidAmount == loan.principal) {
            loan.status = LoanStatus.Repaid;
        }
        loan.updatedAt = block.timestamp;

        emit LoanRepaid(
            loanId,
            msg.sender,
            amount,
            loan.repaidAmount,
            loan.status,
            block.timestamp
        );
    }

    function getLoan(uint256 loanId) external view loanExists(loanId) returns (Loan memory) {
        return loans[loanId];
    }
}
