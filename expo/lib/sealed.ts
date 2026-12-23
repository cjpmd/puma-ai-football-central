import AsyncStorage from "@react-native-async-storage/async-storage";
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// React Native's types declare neither, though both are there on a phone.
declare const TextEncoder: new () => { encode(input: string): Uint8Array };
declare const TextDecoder: new () => { decode(input: Uint8Array): string };

const keychain = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

/**
 * One saved copy of something private, encrypted on this phone. The key stays in the phone's keychain, which holds too
 * little for the copy itself. A browser has no such place, so nothing is saved there.
 */
export function sealedStore(name: string) {
  let last: Promise<unknown> = Promise.resolve();
  // One at a time, so clearing never crosses a save.
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const run = last.then(work, work);
    last = run.catch(() => undefined);
    return run;
  };
  const savedKey = async () => {
    const stored = await SecureStore.getItemAsync(`${name}.key`, keychain);
    return stored ? AESEncryptionKey.import(stored, "base64") : null;
  };
  return {
    /** Null when there is no copy, or it can't be read. */
    read: (): Promise<string | null> =>
      inTurn(async () => {
        if (Platform.OS === "web") return null;
        try {
          const [sealed, key] = [await AsyncStorage.getItem(name), await savedKey()];
          return sealed && key ? new TextDecoder().decode(await aesDecryptAsync(AESSealedData.fromCombined(fromHex(sealed)), key)) : null;
        } catch {
          return null;
        }
      }),
    write: (value: string): Promise<void> =>
      inTurn(async () => {
        if (Platform.OS === "web") return;
        let key = await savedKey();
        if (!key) {
          key = await AESEncryptionKey.generate();
          await SecureStore.setItemAsync(`${name}.key`, await key.encoded("base64"), keychain);
        }
        await AsyncStorage.setItem(name, toHex(await (await aesEncryptAsync(new TextEncoder().encode(value), key)).combined()));
      }),
    clear: (): Promise<void> =>
      inTurn(async () => {
        if (Platform.OS === "web") return;
        await AsyncStorage.removeItem(name);
        await SecureStore.deleteItemAsync(`${name}.key`, keychain);
      }),
  };
}
