import { describe, expect, it } from "bun:test";

import { accountProblems, refusedSignUp, usualFormat } from "./account";

describe("a new account's details", () => {
  it("accepts a name, an email and eight characters", () => {
    expect(accountProblems({ name: "Sam", email: " sam@club.co.uk ", password: "12345678" })).toEqual({});
  });
  it("says what is wrong against each box at once", () => {
    expect(Object.keys(accountProblems({ name: " ", email: "sam@club", password: "short" }))).toEqual(["name", "email", "password"]);
  });
  it("puts the server's refusal against the right box", () => {
    expect(refusedSignUp(new Error("User already registered")).taken).toBe(true);
    expect(refusedSignUp(new Error("Password should be stronger")).password).toBeDefined();
    expect(refusedSignUp(new Error("Network request failed")).form).toBeDefined();
  });
});

describe("the usual size of game", () => {
  it("grows with the age group", () => {
    expect(["U7", "U10", "U12", "U13", "Adult"].map(usualFormat)).toEqual(["5-a-side", "7-a-side", "9-a-side", "11-a-side", "11-a-side"]);
  });
});
