import type {
  CreateMemberLoginCodeInput,
  CreateMemberLoginCodeResult,
  MemberCodeChallengeResult,
  MemberCodeProof,
  MemberCodePurpose,
  MemberCodeRules,
  MemberLoginCodeCap,
  MemberLoginCodeRecord,
  RequestMemberCodeInput
} from "./member-auth.repository.js";
import {
  memberAuthCodeMatches,
  undeliveredCodeHash
} from "./member_auth_code.js";
import {
  memberCodeDecision,
  nextLoginCodeAt
} from "./member_login_code_rules.js";

/** The in-memory repository's login codes; it runs one change at a time. */
export class InMemoryMemberLoginCodeStore {
  private loginCodes: MemberLoginCodeRecord[] = [];

  create(
    input: CreateMemberLoginCodeInput,
    cap: MemberLoginCodeCap
  ): CreateMemberLoginCodeResult {
    const retryAt = nextLoginCodeAt(
      this.countedCodes(input.email, input.purpose, cap),
      cap
    );
    return retryAt
      ? { status: "limited", retryAt }
      : { status: "created", code: this.addLoginCode(input) };
  }

  find(id: string): MemberLoginCodeRecord | null {
    return this.loginCodes.find((code) => code.id === id) ?? null;
  }

  request(
    { codeHashFor, ...input }: RequestMemberCodeInput,
    rules: MemberCodeRules
  ): MemberCodeChallengeResult {
    const decision = memberCodeDecision(
      this.countedCodes(input.email, input.purpose, rules),
      input.createdAt,
      rules
    );
    if (decision.status === "limited") {
      return decision;
    }
    if (decision.status === "existing") {
      const { code } = decision;
      const codeIsNew =
        codeHashFor !== null && code.codeHash === undeliveredCodeHash;
      if (codeIsNew) {
        code.codeHash = codeHashFor(code.id);
      }
      return { status: "accepted", code, codeIsNew };
    }
    for (const code of this.loginCodes) {
      if (code.email === input.email && code.purpose === input.purpose) {
        code.consumedAt ??= input.createdAt;
      }
    }
    const code = this.addLoginCode({
      ...input,
      codeHash: codeHashFor?.(input.id) ?? undeliveredCodeHash
    });
    return { status: "accepted", code, codeIsNew: codeHashFor !== null };
  }

  /** The email the entered code proves, consuming the challenge. */
  consume(proof: MemberCodeProof, purpose: MemberCodePurpose): string | null {
    const code = this.find(proof.challengeId);
    if (
      !code ||
      code.consumedAt !== null ||
      code.expiresAt <= proof.completedAt ||
      code.failedAttempts >= proof.maxFailedAttempts ||
      code.purpose !== purpose
    ) {
      return null;
    }
    if (!memberAuthCodeMatches(code.codeHash, proof.codeHash)) {
      code.failedAttempts += 1;
      return null;
    }
    code.consumedAt = proof.completedAt;
    return code.email;
  }

  markUndelivered(id: string, codeHash: string) {
    const code = this.find(id);
    if (code?.codeHash === codeHash) {
      code.codeHash = undeliveredCodeHash;
    }
  }

  remove(matches: (code: MemberLoginCodeRecord) => boolean) {
    this.loginCodes = this.loginCodes.filter((code) => !matches(code));
  }

  /** The email's codes of the purpose that count for the cap, oldest first. */
  private countedCodes(
    email: string,
    purpose: string,
    cap: MemberLoginCodeCap
  ) {
    return this.loginCodes.filter(
      (code) =>
        code.email === email &&
        code.purpose === purpose &&
        code.createdAt > cap.countedSince
    );
  }

  private addLoginCode(
    input: CreateMemberLoginCodeInput
  ): MemberLoginCodeRecord {
    const record = {
      id: input.id,
      email: input.email,
      purpose: input.purpose,
      displayName: input.displayName ?? null,
      passwordHash: input.passwordHash ?? null,
      codeHash: input.codeHash,
      failedAttempts: 0,
      expiresAt: input.expiresAt,
      consumedAt: null,
      createdAt: input.createdAt
    };
    this.loginCodes.push(record);
    return record;
  }
}
