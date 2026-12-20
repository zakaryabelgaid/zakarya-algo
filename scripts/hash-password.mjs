import { hash } from "@node-rs/argon2";
import readline from "node:readline";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true,
});

let muted = false;
const originalWrite = rl._writeToOutput.bind(rl);
rl._writeToOutput = (value) => {
  if (!muted) originalWrite(value);
};

const ask = (prompt) =>
  new Promise((resolve) => {
    process.stdout.write(prompt);
    rl.question("", resolve);
  });

const password = await ask("Admin password: ");
muted = true;
const confirmation = await ask("\nConfirm password: ");
muted = false;
process.stdout.write("\n");

if (password !== confirmation) {
  rl.close();
  console.error("Passwords do not match.");
  process.exit(1);
}
if (password.length < 12) {
  rl.close();
  console.error("Use at least 12 characters.");
  process.exit(1);
}

const digest = await hash(password, {
  algorithm: 2, // Argon2id
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
  outputLen: 32,
});

rl.close();
console.log("\nADMIN_PASSWORD_HASH=");
console.log(digest);
