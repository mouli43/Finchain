const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const signers = await hre.ethers.getSigners();
  const deployer = signers[0];
  const lenderAccount = signers[1];
  const borrowerAccount = signers[2];
  const auditorAccount = signers[3];

  const LoanManager = await hre.ethers.getContractFactory("LoanManager");
  const loanManager = await LoanManager.deploy();
  await loanManager.waitForDeployment();

  const contractAddress = await loanManager.getAddress();

  // Grant lender role to Hardhat account #1 so demo backend can distinguish Admin (#0) and Lender (#1)
  const tx = await loanManager.setLender(lenderAccount.address, true);
  await tx.wait();

  const artifact = await hre.artifacts.readArtifact("LoanManager");
  const outputPath = path.resolve(__dirname, "../../shared/contract_artifact.json");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  const payload = {
    network: hre.network.name,
    chainId: Number((await hre.ethers.provider.getNetwork()).chainId),
    contractName: "LoanManager",
    contractAddress,
    accounts: {
      admin: deployer.address,
      lender: lenderAccount.address,
      borrower: borrowerAccount.address,
      auditor: auditorAccount.address,
    },
    abi: artifact.abi,
  };

  fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2));
  console.log("LoanManager deployed to:", contractAddress);
  console.log("Admin:", deployer.address);
  console.log("Lender:", lenderAccount.address);
  console.log("Wrote shared artifact to:", outputPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
