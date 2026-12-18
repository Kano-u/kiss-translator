/* eslint-disable testing-library/no-container, testing-library/no-node-access */
import { act } from "react";
import { createRoot } from "react-dom/client";
import DoubaoAccounts from "./DoubaoAccounts";
import {
  getDoubaoAccounts,
  testDoubaoAccount,
} from "../../libs/doubaoAccounts";

jest.mock("../../hooks/I18n", () => ({
  useI18n: () => (key) =>
    key === "doubao_account_test_result" ? "翻译测试通过：{text}" : key,
}));
jest.mock("../../libs/doubaoAccounts", () => ({
  getDoubaoAccounts: jest.fn(),
  testDoubaoAccount: jest.fn(),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
let container;
let root;

beforeEach(() => {
  getDoubaoAccounts.mockReturnValue([
    { index: 0, cookie: "sessionid=one", identity: "sessionid=…one" },
    { index: 1, cookie: "sessionid=two", identity: "" },
  ]);
  testDoubaoAccount.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = () =>
  act(async () => {
    root.render(<DoubaoAccounts />);
  });

const buttons = () =>
  Array.from(container.querySelectorAll("button")).filter(
    (node) => node.textContent === "doubao_account_test"
  );

test("shows connected accounts without exposing full cookies", async () => {
  await render();
  expect(container.textContent).toContain("doubao_accounts_count");
  expect(container.textContent).toContain("sessionid=…one");
  expect(container.textContent).toContain("doubao_account_cookie_hidden");
  expect(container.textContent).not.toContain("sessionid=one");
  expect(container.textContent).not.toContain("sessionid=two");
  expect(buttons()).toHaveLength(2);
});

test("tests a single account and shows success and failure results", async () => {
  testDoubaoAccount
    .mockResolvedValueOnce({ preview: "你好" })
    .mockRejectedValueOnce(new Error("HTTP 500"));
  await render();

  await act(async () => {
    buttons()[0].click();
    await Promise.resolve();
  });
  expect(testDoubaoAccount).toHaveBeenNthCalledWith(1, "sessionid=one");
  expect(container.textContent).toContain("翻译测试通过：你好");
  expect(container.textContent).toContain("你好");

  await act(async () => {
    buttons()[1].click();
    await Promise.resolve();
  });
  expect(testDoubaoAccount).toHaveBeenNthCalledWith(2, "sessionid=two");
  expect(container.textContent).toContain(
    "doubao_account_test_failed：HTTP 500"
  );
});

test("explains how to generate cookies when no account is available", async () => {
  getDoubaoAccounts.mockReturnValue([]);
  await render();
  expect(container.textContent).toContain("doubao_accounts_empty");
  expect(buttons()).toHaveLength(0);
});
