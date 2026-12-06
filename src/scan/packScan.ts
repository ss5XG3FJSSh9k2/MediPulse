import type { ParsedBillItem, ParsedPack } from '@/domain/packText';

let pendingPack: ParsedPack | null = null;
let pendingBillQueue: ParsedBillItem[] = [];

export function setPendingPackScan(pack: ParsedPack): void {
  pendingPack = pack;
}

export function takePendingPackScan(): ParsedPack | null {
  const v = pendingPack;
  pendingPack = null;
  return v;
}

export function setPendingBillQueue(items: ParsedBillItem[]): void {
  pendingBillQueue = [...items];
}

export function popNextBillItem(): ParsedBillItem | null {
  return pendingBillQueue.shift() ?? null;
}

export function hasMoreBillItems(): boolean {
  return pendingBillQueue.length > 0;
}

export function clearPendingBillQueue(): void {
  pendingBillQueue = [];
}
