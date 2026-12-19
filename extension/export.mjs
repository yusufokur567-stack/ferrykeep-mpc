import { LocalizedError, message } from "./i18n.mjs";
import { providers } from "./providers.mjs";

const encoder = new TextEncoder();

export function conversationMarkdown(chat) {
  const provider = providers[chat.source.provider]?.name ?? chat.source.provider;
  return [
    `# ${chat.source.title.replace(/\r?\n/g, " ")}`,
    chat.messages.map(({ role, text }) => `## ${role === "user" ? message("user_speaker") : provider}\n\n${text}`).join("\n\n"),
  ].join("\n\n") + "\n";
}

export function download(name, blob) {
  const anchor = document.createElement("a");
  const url = URL.createObjectURL(blob);
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return value;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

function zipHeader(size, signature) {
  const header = new DataView(new ArrayBuffer(size));
  header.setUint32(0, signature, true);
  return header;
}

export function zip(entries) {
  const files = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  if (entries.length > 65535) throw new LocalizedError("zip_limit");

  for (const [name, value] of entries) {
    const filename = encoder.encode(name);
    const bytes = typeof value === "string" ? encoder.encode(value) : value;
    const checksum = crc32(bytes);
    const local = zipHeader(30, 0x04034b50);
    const central = zipHeader(46, 0x02014b50);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, checksum, true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, filename.length, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer).set(new Uint8Array(local.buffer, 4, 26), 6);
    central.setUint32(42, offset, true);
    files.push(local.buffer, filename, bytes);
    directory.push(central.buffer, filename);
    offset += local.byteLength + filename.length + bytes.length;
    directorySize += central.byteLength + filename.length;
  }

  const end = zipHeader(22, 0x06054b50);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end.buffer], { type: "application/zip" });
}

function safeName(name) {
  return name.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, "_").trim().slice(0, 130) || "kayit";
}

export function projectZip(project, items) {
  const entries = [["project.json", JSON.stringify(project, null, 2)]];
  for (const [index, item] of items.entries()) {
    const name = `${index + 1}-${safeName(item.title)}`;
    if (item.kind === "file") {
      entries.push([`files/${name}`, Uint8Array.from(atob(item.data), (character) => character.charCodeAt(0))]);
    } else {
      entries.push([`chats/${name}.md`, item.text ?? ""]);
    }
  }
  return zip(entries);
}
