import { callFunction, createAccount } from "./backend";

/**
 * The first account owns the copy, and closes the door behind it. The tests need
 * many accounts, so the owner opens the door again.
 */
export default async function openSignups(): Promise<void> {
  const account = await createAccount("Owner");
  const isOwner = await callFunction<boolean>(account, "is_owner");
  if (isOwner) await callFunction(account, "set_signups_open", { p_open: true });
}
