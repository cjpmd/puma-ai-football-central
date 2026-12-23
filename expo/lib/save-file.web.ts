/// <reference lib="dom" />

/** Saves a table as a spreadsheet file, named after what it holds. */
export async function shareTable(title: string, table: string): Promise<void> {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([table], { type: "text/csv" }));
  link.download = `${title}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
