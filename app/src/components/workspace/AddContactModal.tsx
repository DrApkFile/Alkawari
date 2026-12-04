"use client";

import { useState } from "react";
import { isAddress } from "viem";
import type { AddressBookEntry } from "@alkawari/core";
import { checkEntry } from "../../lib/addressBook.ts";
import { PillButton } from "../ui/PillButton.tsx";
import { ERROR, FIELD, INPUT } from "../ui/styles.ts";
import { GlassModal } from "./GlassModal.tsx";

const BAD_CHECKSUM = "The address mixes upper and lower case but its checksum does not match. Check it was copied correctly; nothing was saved.";

function checksumProblem(address: string): string | null {
  const trimmed = address.trim();
  const hex = trimmed.slice(2);
  const mixed = /[a-f]/.test(hex) && /[A-F]/.test(hex);
  return mixed && isAddress(trimmed, { strict: false }) && !isAddress(trimmed, { strict: true }) ? BAD_CHECKSUM : null;
}

interface Props {
  readonly book: readonly AddressBookEntry[];
  readonly onAdd: (book: readonly AddressBookEntry[]) => void;
  readonly onClose: () => void;
}

export function AddContactModal({ book, onAdd, onClose }: Props) {
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  function add() {
    const problem = checksumProblem(address);
    if (problem !== null) {
      setMessage(problem);
      return;
    }
    const checked = checkEntry(label, address, book);
    if (!checked.ok) {
      setMessage(checked.message);
      return;
    }
    onAdd([...book, checked.entry]);
    onClose();
  }

  return (
    <GlassModal label="Add contact" onClose={onClose}>
      <div className="space-y-3">
        <label className={FIELD}>
          Name
          <input className={INPUT} value={label} onChange={(event) => { setLabel(event.target.value); }} placeholder="savings" />
        </label>
        <label className={FIELD}>
          Address
          <input className={INPUT} value={address} onChange={(event) => { setAddress(event.target.value); }} placeholder="0x…" spellCheck={false} />
        </label>
        <p className="text-[12px] text-[#5E6470]">Kept only in this browser. The address is checked, including its checksum when it is mixed case.</p>
        {message !== null && <p className={ERROR} role="alert">{message}</p>}
        <PillButton onClick={add}>Add</PillButton>
      </div>
    </GlassModal>
  );
}
