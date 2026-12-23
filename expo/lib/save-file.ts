import { Share } from "react-native";

/** Hands a table on through the phone's share sheet. The website build saves a file instead. */
export async function shareTable(title: string, table: string): Promise<void> {
  await Share.share({ title, message: table });
}
