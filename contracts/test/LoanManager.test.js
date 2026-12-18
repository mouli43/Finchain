const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("LoanManager", function () {
  async function deployFixture() {
    const [admin, lender, borrower, otherUser] = await ethers.getSigners();
    const LoanManager = await ethers.getContractFactory("LoanManager");
    const loanManager = await LoanManager.deploy();
    await loanManager.waitForDeployment();

    await loanManager.setLender(lender.address, true);
    return { loanManager, admin, lender, borrower, otherUser };
  }

  describe("Success Cases", function () {
    it("should allow full lifecycle: apply -> approve -> setAgreementCid -> disburse -> partial & full repay", async function () {
      const { loanManager, lender, borrower } = await deployFixture();

      // 1. Apply
      await expect(loanManager.connect(borrower).applyLoan(100000))
        .to.emit(loanManager, "LoanApplied");

      let loan = await loanManager.getLoan(1);
      expect(loan.borrower).to.equal(borrower.address);
      expect(loan.principal).to.equal(100000n);
      expect(loan.status).to.equal(0n); // Applied

      // 2. Approve
      await expect(loanManager.connect(lender).approveLoan(1, "Low AI risk and healthy income"))
        .to.emit(loanManager, "LoanApproved");

      loan = await loanManager.getLoan(1);
      expect(loan.status).to.equal(1n); // Approved
      expect(loan.reason).to.equal("Low AI risk and healthy income");

      // 3. Store agreement CID
      await expect(loanManager.connect(lender).setAgreementCid(1, "bafybeidemoagreementcid123"))
        .to.emit(loanManager, "DocumentStored");

      loan = await loanManager.getLoan(1);
      expect(loan.agreementCid).to.equal("bafybeidemoagreementcid123");

      // 4. Disburse
      await expect(loanManager.connect(lender).disburse(1))
        .to.emit(loanManager, "LoanDisbursed");

      loan = await loanManager.getLoan(1);
      expect(loan.status).to.equal(3n); // Disbursed

      // 5. Partial repay
      await expect(loanManager.connect(borrower).repay(1, 40000))
        .to.emit(loanManager, "LoanRepaid");

      loan = await loanManager.getLoan(1);
      expect(loan.repaidAmount).to.equal(40000n);
      expect(loan.status).to.equal(3n); // Still Disbursed

      // 6. Final repay closes loan
      await expect(loanManager.connect(borrower).repay(1, 60000))
        .to.emit(loanManager, "LoanRepaid");

      loan = await loanManager.getLoan(1);
      expect(loan.repaidAmount).to.equal(100000n);
      expect(loan.status).to.equal(4n); // Repaid
    });

    it("should allow lender to reject an applied loan with a reason", async function () {
      const { loanManager, lender, borrower } = await deployFixture();
      await loanManager.connect(borrower).applyLoan(50000);

      await expect(loanManager.connect(lender).rejectLoan(1, "High existing debt ratio"))
        .to.emit(loanManager, "LoanRejected");

      const loan = await loanManager.getLoan(1);
      expect(loan.status).to.equal(2n); // Rejected
      expect(loan.reason).to.equal("High existing debt ratio");
    });
  });

  describe("Failure / Revert Cases", function () {
    it("should revert when non-lender tries to approve a loan", async function () {
      const { loanManager, borrower, otherUser } = await deployFixture();
      await loanManager.connect(borrower).applyLoan(50000);

      await expect(
        loanManager.connect(otherUser).approveLoan(1, "Unauthorized approval")
      ).to.be.revertedWith("Only lender can approve, reject, or disburse");
    });

    it("should revert when trying to disburse an unapproved loan", async function () {
      const { loanManager, lender, borrower } = await deployFixture();
      await loanManager.connect(borrower).applyLoan(50000);

      await expect(
        loanManager.connect(lender).disburse(1)
      ).to.be.revertedWith("Cannot disburse unapproved loan");
    });

    it("should revert when trying to disburse a rejected loan", async function () {
      const { loanManager, lender, borrower } = await deployFixture();
      await loanManager.connect(borrower).applyLoan(50000);
      await loanManager.connect(lender).rejectLoan(1, "Insufficient income");

      await expect(
        loanManager.connect(lender).disburse(1)
      ).to.be.revertedWith("Cannot disburse unapproved loan");
    });

    it("should revert when trying to disburse a loan twice", async function () {
      const { loanManager, lender, borrower } = await deployFixture();
      await loanManager.connect(borrower).applyLoan(50000);
      await loanManager.connect(lender).approveLoan(1, "Approved");
      await loanManager.connect(lender).disburse(1);

      await expect(
        loanManager.connect(lender).disburse(1)
      ).to.be.revertedWith("Loan already disbursed");
    });

    it("should revert when repayment exceeds outstanding balance", async function () {
      const { loanManager, lender, borrower } = await deployFixture();
      await loanManager.connect(borrower).applyLoan(50000);
      await loanManager.connect(lender).approveLoan(1, "Approved");
      await loanManager.connect(lender).disburse(1);
      await loanManager.connect(borrower).repay(1, 30000);

      await expect(
        loanManager.connect(borrower).repay(1, 25000)
      ).to.be.revertedWith("Repayment exceeds outstanding balance");
    });

    it("should revert when trying to repay a non-disbursed or closed loan", async function () {
      const { loanManager, lender, borrower } = await deployFixture();
      await loanManager.connect(borrower).applyLoan(50000);

      // Non-disbursed (Applied)
      await expect(
        loanManager.connect(borrower).repay(1, 10000)
      ).to.be.revertedWith("Cannot repay a non-disbursed loan");

      // Approve, disburse, fully repay -> Closed
      await loanManager.connect(lender).approveLoan(1, "Approved");
      await loanManager.connect(lender).disburse(1);
      await loanManager.connect(borrower).repay(1, 50000);

      await expect(
        loanManager.connect(borrower).repay(1, 1000)
      ).to.be.revertedWith("Cannot repay a closed loan");
    });

    it("should revert when approving or rejecting without a reason", async function () {
      const { loanManager, lender, borrower } = await deployFixture();
      await loanManager.connect(borrower).applyLoan(50000);

      await expect(
        loanManager.connect(lender).approveLoan(1, "")
      ).to.be.revertedWith("Approval reason is required");
    });
  });
});
