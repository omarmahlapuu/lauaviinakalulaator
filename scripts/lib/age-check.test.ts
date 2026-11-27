import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AGE_SESSION_KEY, readAgeChoice, rememberAgeChoice } from "../../src/data/ageCheck";

function withStorage(storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined, run: () => void) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: storage });
    try { run(); } finally {
        if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
        else Reflect.deleteProperty(globalThis, "sessionStorage");
    }
}
test("age checks start closed and accept only exact saved choices", () => {
    for (const value of [null, "", "yes", "true", "ADULT", "18"]) withStorage({ getItem: () => value, setItem() {}, removeItem() {} }, () => assert.equal(readAgeChoice(), "pending"));
    for (const value of ["adult", "minor"] as const) withStorage({ getItem: () => value, setItem() {}, removeItem() {} }, () => assert.equal(readAgeChoice(), value));
});
test("session choices persist and changing an answer removes only the age key", () => {
    const values = new Map<string, string>([["other-setting", "keep"]]);
    withStorage({ getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: key => { values.delete(key); } }, () => {
        rememberAgeChoice("minor"); assert.equal(readAgeChoice(), "minor");
        rememberAgeChoice("pending"); assert.equal(readAgeChoice(), "pending"); assert(!values.has(AGE_SESSION_KEY));
        rememberAgeChoice("adult"); assert.equal(readAgeChoice(), "adult"); assert.equal(values.get("other-setting"), "keep");
    });
});
test("missing or blocked storage fails closed without preventing an in-memory choice", () => {
    withStorage(undefined, () => { assert.equal(readAgeChoice(), "pending"); assert.doesNotThrow(() => rememberAgeChoice("adult")); });
    const blocked = () => { throw new Error("Storage blocked"); };
    withStorage({ getItem: blocked, setItem: blocked, removeItem: blocked }, () => {
        assert.equal(readAgeChoice(), "pending");
        for (const value of ["pending", "adult", "minor"] as const) assert.doesNotThrow(() => rememberAgeChoice(value));
    });
});
test("calculator and direct game links share the gate while information pages remain accessible", () => {
    const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
    const app = read("src/app/ClientApp.tsx"), gate = read("src/components/AgeGate.tsx");
    assert(app.includes("<AgeGate><App"));
    for (const route of ["src/app/page.tsx", "src/app/mang/page.tsx", "src/app/mang/taara-kuningas/page.tsx", "src/app/mang/vahele-jaid/page.tsx"]) assert(read(route).includes("<ClientApp"));
    assert.doesNotMatch(read("src/app/about/page.tsx"), /AgeGate/);
    assert.match(gate, /if \(choice === "adult"\) return/);
    assert(gate.includes('role="dialog"')); assert(gate.includes('aria-modal="true"'));
    assert(gate.includes('event.key === "Escape"')); assert(gate.includes('event.key !== "Tab"'));
    assert.doesNotMatch(gate, /fetch\(|localStorage|document\.cookie/);
});
