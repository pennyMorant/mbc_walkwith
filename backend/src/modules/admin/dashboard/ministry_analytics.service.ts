import type {
  AdminDashboardResponse,
  AdminRole,
  DashboardMetric
} from "@mbc/api-contracts";

import { appError } from "../../../shared/http/app-error.js";
import type { CareService } from "../../care/care.service.js";
import type { GivingService } from "../../giving/giving.service.js";
import type { LifePostService } from "../../life/life-post.service.js";
import type { MemberService } from "../../members/member.service.js";
import type { NewcomerService } from "../../newcomers/newcomer.service.js";
import type { PrayerService } from "../../prayer/prayer.service.js";
import type { SermonService } from "../../sermons/sermon.service.js";
import type { SettingsService } from "../../settings/settings.service.js";
import type { WorshipService } from "../../worship/worship.service.js";
import { roleHasPermission } from "../auth/admin-rbac.js";
import type { AdminRegistrationService } from "../auth/admin_registration.service.js";
import {
  buildDashboardActionItems,
  dueCareItem,
  dueNewcomersItem,
  pendingAdminUsersItem,
  pendingMembersItem,
  worshipVideoItem,
  mergeRecentDashboardContent
} from "./dashboard_projections.js";
import { yearInTimeZone } from "../../giving/giving_calculations.js";
import { readChurchTimeZone } from "../../settings/church_time_zone.js";

type MinistryAnalyticsDependencies = {
  sermons: Pick<
    SermonService,
    "countByStatus" | "listRecentlyUpdatedSummaries"
  >;
  lifePosts: Pick<
    LifePostService,
    | "countPosts"
    | "countByStatus"
    | "listRecentlyUpdatedSummaries"
    | "summarizeEventParticipation"
  >;
  prayers: Pick<PrayerService, "countAdminByStatus">;
  giving: Pick<GivingService, "summarizeTransactions">;
  settings: Pick<SettingsService, "getByKey">;
  worship: Pick<WorshipService, "missesVideo">;
  members: Pick<MemberService, "countPending">;
  newcomers: Pick<NewcomerService, "countDue">;
  care: Pick<CareService, "countDue">;
  adminRegistration: Pick<AdminRegistrationService, "countPending">;
  now?: () => Date;
  onBuildFailure?: (
    error: unknown,
    context: { role: AdminRole; attemptedAt: string; hasSnapshot: boolean }
  ) => void;
};

export class MinistryAnalyticsService {
  private readonly snapshots = new Map<AdminRole, AdminDashboardResponse>();
  private readonly now: () => Date;

  constructor(private readonly dependencies: MinistryAnalyticsDependencies) {
    this.now = dependencies.now ?? (() => new Date());
  }

  async dashboard(role: AdminRole): Promise<AdminDashboardResponse> {
    const attemptedAt = this.now().toISOString();
    try {
      const response = await this.buildDashboard(role, attemptedAt);
      this.snapshots.set(role, response);
      return response;
    } catch (error) {
      const snapshot = this.snapshots.get(role);
      this.dependencies.onBuildFailure?.(error, {
        role,
        attemptedAt,
        hasSnapshot: Boolean(snapshot)
      });
      if (snapshot) {
        return {
          ...snapshot,
          snapshot: {
            status: "stale",
            generatedAt: snapshot.snapshot.generatedAt,
            attemptedAt,
            errorCode: "analytics_build_failed"
          }
        };
      }
      throw appError({
        code: "analytics_build_failed",
        category: "external_dependency_failed",
        sourceLayer: "feature",
        statusCode: 503,
        message: "Dashboard analytics could not be built.",
        recoverable: true,
        retryable: true,
        evidence: { attemptedAt },
        nextAction: "retry"
      });
    }
  }

  private async buildDashboard(
    role: AdminRole,
    generatedAt: string
  ): Promise<AdminDashboardResponse> {
    const [
      sermonMetrics,
      lifeMetrics,
      prayerMetrics,
      givingMetrics,
      recentContent,
      worshipItems,
      approvalItems,
      contactItems
    ] = await Promise.all([
        this.sermonMetrics(role),
        this.lifeMetrics(role),
        this.prayerMetrics(role),
        this.givingMetrics(role, new Date(generatedAt)),
        this.recentContent(role),
        this.worshipItems(role, new Date(generatedAt)),
        this.approvalItems(role),
        this.contactItems(role)
      ]);

    const metrics = [
      ...sermonMetrics,
      ...lifeMetrics,
      ...prayerMetrics,
      ...givingMetrics
    ];

    return {
      snapshot: {
        status: "fresh",
        generatedAt,
        attemptedAt: generatedAt,
        errorCode: null
      },
      metrics,
      actionItems: [
        ...worshipItems,
        ...approvalItems,
        ...contactItems,
        ...buildDashboardActionItems(metrics)
      ],
      recentContent
    };
  }

  /** First in today's work: the service does not wait. */
  private async worshipItems(role: AdminRole, now: Date) {
    return roleHasPermission(role, "worship:manage") &&
      (await this.dependencies.worship.missesVideo(now))
      ? [worshipVideoItem]
      : [];
  }

  /** Who waits to be let in, for those who can approve them. */
  private async approvalItems(role: AdminRole) {
    const [admins, members] = await Promise.all([
      roleHasPermission(role, "users:manage")
        ? this.dependencies.adminRegistration.countPending()
        : 0,
      roleHasPermission(role, "members:approve")
        ? this.dependencies.members.countPending()
        : 0
    ]);
    return [
      ...(admins > 0 ? [pendingAdminUsersItem(admins)] : []),
      ...(members > 0 ? [pendingMembersItem(members)] : [])
    ];
  }

  /** The people to contact today, for those who follow them up. */
  private async contactItems(role: AdminRole) {
    const [newcomers, care] = await Promise.all([
      roleHasPermission(role, "newcomers:manage")
        ? this.dependencies.newcomers.countDue()
        : 0,
      roleHasPermission(role, "care:manage")
        ? this.dependencies.care.countDue(role)
        : 0
    ]);
    return [
      ...(newcomers > 0 ? [dueNewcomersItem(newcomers)] : []),
      ...(care > 0 ? [dueCareItem(care)] : [])
    ];
  }

  private async sermonMetrics(role: AdminRole): Promise<DashboardMetric[]> {
    if (!roleHasPermission(role, "sermons:read")) {
      return [];
    }
    const [draft, published, review] = await Promise.all([
      this.dependencies.sermons.countByStatus("draft"),
      this.dependencies.sermons.countByStatus("published"),
      this.dependencies.sermons.countByStatus("needs_review")
    ]);
    return [
      metric(
        "draft_sermons",
        "dashboard.metric.draftSermons",
        draft,
        "primary",
        "/sermons"
      ),
      metric(
        "published_sermons",
        "dashboard.metric.publishedSermons",
        published,
        "success",
        "/sermons"
      ),
      metric(
        "review_queue",
        "dashboard.metric.reviewQueue",
        review,
        "warning",
        "/sermons"
      )
    ];
  }

  private async lifeMetrics(role: AdminRole): Promise<DashboardMetric[]> {
    if (!roleHasPermission(role, "life_posts:read")) {
      return [];
    }
    const [posts, review, participation] = await Promise.all([
      this.dependencies.lifePosts.countPosts(),
      this.dependencies.lifePosts.countByStatus("needs_review"),
      this.dependencies.lifePosts.summarizeEventParticipation()
    ]);
    return [
      metric(
        "life_posts",
        "dashboard.metric.lifePosts",
        posts,
        "secondary",
        "/life-posts"
      ),
      metric(
        "event_registrants",
        "dashboard.metric.eventRegistrants",
        participation.attendeeCount,
        "info",
        "/life-posts"
      ),
      metric(
        "life_review_queue",
        "dashboard.metric.lifeReviewQueue",
        review,
        review > 0 ? "warning" : "success",
        "/life-posts"
      )
    ];
  }

  private async recentContent(role: AdminRole) {
    const [sermons, lifePosts] = await Promise.all([
      roleHasPermission(role, "sermons:read")
        ? this.dependencies.sermons.listRecentlyUpdatedSummaries(6)
        : Promise.resolve([]),
      roleHasPermission(role, "life_posts:read")
        ? this.dependencies.lifePosts.listRecentlyUpdatedSummaries(6)
        : Promise.resolve([])
    ]);
    return mergeRecentDashboardContent(sermons, lifePosts, 6);
  }

  private async prayerMetrics(role: AdminRole): Promise<DashboardMetric[]> {
    if (!roleHasPermission(role, "prayer:read")) {
      return [];
    }
    const pending = await this.dependencies.prayers.countAdminByStatus("pending");
    return [
      metric(
        "pending_prayers",
        "dashboard.metric.pendingPrayers",
        pending,
        pending > 0 ? "warning" : "success",
        "/prayer"
      )
    ];
  }

  private async givingMetrics(
    role: AdminRole,
    generatedAt: Date
  ): Promise<DashboardMetric[]> {
    if (!roleHasPermission(role, "giving:read")) {
      return [];
    }
    const year = yearInTimeZone(
      generatedAt,
      await readChurchTimeZone(this.dependencies.settings)
    );
    const summary = await this.dependencies.giving.summarizeTransactions({
      year,
      status: "succeeded",
      limit: 1
    });
    return [
      metric(
        "giving_year_total",
        "dashboard.metric.givingYearTotal",
        summary.totalAmountCents,
        "success",
        "/giving",
        "currency",
        summary.currency
      ),
      metric(
        "giving_transaction_count",
        "dashboard.metric.givingTransactions",
        summary.transactionCount,
        "primary",
        "/giving"
      )
    ];
  }
}

function metric(
  id: string,
  labelKey: string,
  value: number,
  tone: DashboardMetric["tone"],
  path: string,
  format: DashboardMetric["format"] = "count",
  currency: string | null = null
): DashboardMetric {
  return { id, labelKey, value, tone, format, currency, path };
}
