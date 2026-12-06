"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { cancelSubscription, resumeSubscription } from "@/lib/billing";

export async function cancelSub(id: string) {
  const user = await requireUser();
  await cancelSubscription(user.id, id);
  revalidatePath("/", "layout");
}

export async function resumeSub(id: string) {
  const user = await requireUser();
  await resumeSubscription(user.id, id);
  revalidatePath("/", "layout");
}
