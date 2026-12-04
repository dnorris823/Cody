import { describe, expect, it } from "vitest";
import { guardWrite, NeverStoreError, scanForNeverStore } from "../shared/neverStore.ts";

describe("never-store guard", () => {
  it("lets ordinary chore text through", () => {
    expect(() => guardWrite("Run the dishwasher", "Wash bottles before bed")).not.toThrow();
  });

  it.each([
    ["an Anthropic key", "sk-ant-api03-abcdefghijklmnopqrstuvwxyz"],
    ["a card number", "card 4111 1111 1111 1111"],
    ["an SSN", "ssn 123-45-6789"],
    ["a password assignment", "wifi password: hunter2"],
    ["a private key", "-----BEGIN RSA PRIVATE KEY-----"],
  ])("refuses %s", (_label, text) => {
    expect(() => guardWrite(text)).toThrow(NeverStoreError);
  });

  it("ignores long numbers that fail the card checksum", () => {
    expect(scanForNeverStore("order 1234 5678 9012 3456")).toEqual([]);
  });

  it("never puts the matched text in the error", () => {
    try {
      guardWrite("password: hunter2");
    } catch (error) {
      expect((error as Error).message).not.toContain("hunter2");
    }
  });
});
