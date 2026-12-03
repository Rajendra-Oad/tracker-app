const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface EncryptedBackupEnvelope {
  format: "htf-encrypted-backup";
  version: 1;
  kdf: "PBKDF2-SHA256";
  iterations: number;
  cipher: "AES-256-GCM";
  salt: string;
  iv: string;
  ciphertext: string;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto API is not available in this browser.");
  }
  const encoder = new TextEncoder();
  const baseKey = await subtle.importKey(
    "raw",
    encoder.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );
  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt.buffer as ArrayBuffer,
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    usage,
  );
}

export function isEncryptedBackupEnvelope(rawText: string): boolean {
  try {
    const parsed = JSON.parse(rawText) as Partial<EncryptedBackupEnvelope> | null;
    return Boolean(
      parsed &&
      typeof parsed === "object" &&
      parsed.format === "htf-encrypted-backup" &&
      parsed.version === 1 &&
      typeof parsed.salt === "string" &&
      typeof parsed.iv === "string" &&
      typeof parsed.ciphertext === "string",
    );
  } catch {
    return false;
  }
}

export async function encryptBackupPayload(
  plaintextJson: string,
  passphrase: string,
): Promise<string> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error("Passphrase must be at least 4 characters.");
  }
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle || !cryptoObj.getRandomValues) {
    throw new Error("Web Crypto API is not available in this browser.");
  }
  const salt = cryptoObj.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = cryptoObj.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS, ["encrypt"]);
  const encoded = new TextEncoder().encode(plaintextJson);
  const cipherBuffer = await cryptoObj.subtle.encrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
    key,
    encoded,
  );

  const envelope: EncryptedBackupEnvelope = {
    format: "htf-encrypted-backup",
    version: 1,
    kdf: "PBKDF2-SHA256",
    iterations: PBKDF2_ITERATIONS,
    cipher: "AES-256-GCM",
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuffer)),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackupPayload(
  rawEnvelope: string,
  passphrase: string,
): Promise<string> {
  if (!passphrase) {
    throw new Error("Enter the backup passphrase.");
  }
  let parsed: EncryptedBackupEnvelope;
  try {
    parsed = JSON.parse(rawEnvelope) as EncryptedBackupEnvelope;
  } catch {
    throw new Error("Encrypted backup file is corrupted.");
  }
  if (
    parsed?.format !== "htf-encrypted-backup" ||
    parsed.version !== 1 ||
    !parsed.salt ||
    !parsed.iv ||
    !parsed.ciphertext
  ) {
    throw new Error("Unsupported encrypted backup format.");
  }
  const salt = fromBase64(parsed.salt);
  const iv = fromBase64(parsed.iv);
  const ciphertext = fromBase64(parsed.ciphertext);
  const iterations =
    typeof parsed.iterations === "number" && parsed.iterations >= 10_000
      ? parsed.iterations
      : PBKDF2_ITERATIONS;

  const key = await deriveAesKey(passphrase, salt, iterations, ["decrypt"]);
  try {
    const plainBuffer = await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
      key,
      ciphertext.buffer as ArrayBuffer,
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error("Incorrect passphrase or corrupted encrypted backup.");
  }
}
