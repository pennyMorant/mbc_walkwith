import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { useQueryClient } from "@tanstack/vue-query";
import { describe, expect, test } from "bun:test";

import { useAdminAuthStore } from "../src/core/auth/auth_store";
import { useGivingReview } from "../src/features/giving/composables/use_giving_review";

const api = usePageHarness();
const path = "/giving/transactions/gift-1";

function gift(changes: object = {}) {
  return {
    id: "gift-1",
    provider: "stripe",
    amountCents: 5000,
    category: "offering",
    status: "succeeded",
    refundedAmountCents: 1000,
    reconciliationStatus: "needs_review",
    reviewKey: "refunded:1000",
    givenAt: "2031-03-01T10:00:00.000Z",
    createdAt: "2031-03-01T10:00:00.000Z",
    ...changes
  } as never;
}
const reviewed = {
  reconciliationStatus: "reviewed",
  reviewedAt: "2031-03-02T10:00:00.000Z",
  reviewedByName: "Synthetic Treasurer"
};

describe("marking a gift reviewed", () => {
  test("sends what the drawer showed and shows who reviewed it", async () => {
    api.on(`POST ${path}/review`, () => gift(reviewed));
    const review = api.runController(() => useGivingReview(useQueryClient()));
    review.openTransaction(gift());
    review.reviewTransaction();
    review.reviewTransaction();
    await api.settle();

    const posts = api.sent.filter((request) => request.method === "POST");
    expect(posts.map((request) => request.body)).toEqual([
      { reviewKey: "refunded:1000" }
    ]);
    expect(review.selectedTransaction.value).toMatchObject(reviewed);
    expect(review.canReview.value).toBeFalse();
  });

  test("shows the gift as it is now when it changed since it was opened", async () => {
    api.on(`POST ${path}/review`, () => {
      throw new FailedAnswer(409, "giving_review_outdated", "refresh");
    });
    api.on(`GET ${path}`, () =>
      gift({ refundedAmountCents: 3000, reviewKey: "refunded:3000" })
    );
    const review = api.runController(() => useGivingReview(useQueryClient()));
    review.openTransaction(gift());
    review.reviewTransaction();
    await api.settle();

    expect(review.reviewError.value).not.toBe("");
    expect(review.selectedTransaction.value?.refundedAmountCents).toBe(3000);
    expect(review.canReview.value).toBeTrue();
  });

  test("a late answer leaves another gift alone", async () => {
    api.on(`POST ${path}/review`, () => gift(reviewed));
    const review = api.runController(() => useGivingReview(useQueryClient()));
    review.openTransaction(gift());
    review.reviewTransaction();
    review.openTransaction(gift({ id: "gift-2" }));
    await api.settle();
    expect(review.selectedTransaction.value).toMatchObject({
      id: "gift-2",
      reconciliationStatus: "needs_review"
    });
  });

  test("is not offered without the permission or with nothing to review", () => {
    const review = api.runController(() => {
      useAdminAuthStore().permissions = ["giving:read"];
      return useGivingReview(useQueryClient());
    });
    review.openTransaction(gift());
    expect(review.canReview.value).toBeFalse();

    const manager = api.runController(() => useGivingReview(useQueryClient()));
    manager.openTransaction(gift());
    expect(manager.canReview.value).toBeTrue();
    manager.openTransaction(
      gift({ reconciliationStatus: "reconciled", reviewKey: null })
    );
    expect(manager.canReview.value).toBeFalse();
  });
});
