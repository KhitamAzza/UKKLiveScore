import { ref, update } from 'firebase/database';
import { db } from './firebase';

// Skip 0/O/1/I/L — easy to misread on a phone screen
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateJoinCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return code;
}

export async function regenerateJoinCode(): Promise<string> {
  const newCode = generateJoinCode();
  await update(ref(db, 'meta'), { joinCode: newCode });
  return newCode;
}