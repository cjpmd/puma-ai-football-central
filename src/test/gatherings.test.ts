import { describe, expect, it } from "vitest";

import { formOf, fromRow, linkSite, money, raisedWords, readGathering, toRow } from "@/lib/gatherings";
import web from "@/lib/gatherings.ts?raw";
import phone from "../../expo/lib/gatherings.ts?raw";

const form = (over: Partial<ReturnType<typeof formOf>>) => ({ ...formOf(null), ...over });
const saved = (over: Partial<ReturnType<typeof formOf>>, type: "social" | "fundraising" = "fundraising") => {
  const read = readGathering(type, form(over));
  return "problem" in read ? read.problem : read.gathering;
};

describe("social and fundraising events", () => {
  it("are read the same way by the website and the phone", () => expect(phone).toBe(web));

  it("can be saved with nothing but a date", () => {
    expect(saved({}, "social")).toEqual({ cost: null, link: null, raisingFor: null, target: null, raised: null });
  });

  it("keep amounts and purpose for a fundraiser only", () => {
    const typed = { cost: " £5 a child ", raisingFor: "New goals", target: "£1,250", raised: "320.50" };
    expect(saved(typed)).toEqual({ cost: "£5 a child", link: null, raisingFor: "New goals", target: 1250, raised: 320.5 });
    expect(saved(typed, "social")).toEqual({ cost: "£5 a child", link: null, raisingFor: null, target: null, raised: null });
  });

  it("ask again for an amount that isn't one", () => {
    for (const target of ["lots", "-5", "0", "1.234"]) expect(saved({ target })).toMatch(/target/);
    expect(saved({ raised: "about 300" })).toMatch(/raised/);
    expect(saved({ raised: "0" })).toMatchObject({ raised: 0 });
  });

  it("only take a secure web address for the link", () => {
    expect(saved({ link: "www.justgiving.com/page/fernhill" })).toMatchObject({ link: "https://www.justgiving.com/page/fernhill" });
    expect(saved({ link: "http://pay.example.org/1?a=b" })).toMatchObject({ link: "https://pay.example.org/1?a=b" });
    for (const link of ["javascript:alert(1)", "data:text/html,hi", "pay me in cash", "https://justgiving", "https://good.com@bad.example/x", "mailto:a@b.co"]) expect(saved({ link })).toMatch(/link/);
  });

  it("name the site the button opens", () => {
    expect(linkSite("https://www.GoFundMe.com/f/new-goals?x=1")).toBe("Opens gofundme.com");
    expect(linkSite("https://pay.example.org")).toBe("Opens pay.example.org");
  });

  it("say how the money is going", () => {
    expect(raisedWords({ target: 500, raised: 320 })).toBe("£320 raised of £500");
    expect(raisedWords({ target: 1500, raised: null })).toBe("Target £1,500");
    expect(raisedWords({ target: null, raised: 12.5 })).toBe("£12.50 raised");
    expect(raisedWords({ target: null, raised: null })).toBeNull();
    expect(money(1234567)).toBe("£1,234,567");
  });

  it("come back from the database as they went in", () => {
    const one = { cost: "Free", link: "https://a.example/x", raisingFor: "A trip", target: 500, raised: 0 };
    expect(fromRow(toRow(one))).toEqual(one);
    expect(formOf(one).raised).toBe("0");
  });
});
