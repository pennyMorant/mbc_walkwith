import type {
  ContentLocale,
  EventCheckInCodeCreateRequest,
  EventRegistrationAdminCreateRequest,
  EventRegistrationListQuery,
  EventRegistrationMemberUpdateRequest,
  EventRegistrationRequest,
  EventRegistrationUpdateRequest,
  LifePost,
  LifePostCreateRequest,
  LifePostStatus,
  LifeLatestBulletinQuery,
  LifePostListQuery,
  LifePostPublishRequest,
  LifePostUpdateRequest,
  MemberEventRegistrationListQuery
} from "@mbc/api-contracts";

import {
  dedupeAndSortLifePosts,
  withEventRegistrationSummary
} from "./event_registration_summary.js";
import { LifeEventAttendanceService } from "./life_event_attendance.service.js";
import { LifeEventRegistrationService } from "./life_event_registration.service.js";
import type { LifePostMutationContext } from "./life_post_mutation_policy.js";
import {
  toLocalizedPublicLifePost,
  withLifePostReadState,
  withLifePostReadStates
} from "./life_post_read_projection.js";
import {
  bulletinTypes,
  selectLatestBulletin
} from "./life_latest_bulletin.js";
import { LifePostWriteService } from "./life_post_write.service.js";
import type { LifePostRepository } from "./life-post.repository.js";
import type { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import type { MediaService } from "../media/media.service.js";

/**
 * Member and public reads and member answers come in the request's content
 * locale: each post is translated with the revision it was read at, before
 * the revision is stripped, so a translation of another revision never lands
 * on it and no route reads the post again to find its revision.
 */
export class LifePostService {
  private readonly eventAttendanceService: LifeEventAttendanceService;
  private readonly eventRegistrationService: LifeEventRegistrationService;
  private readonly writeService: LifePostWriteService;

  constructor(
    private readonly repository: LifePostRepository,
    private readonly mediaService: MediaService,
    private readonly localizations: ContentLocalizationService
  ) {
    this.writeService = new LifePostWriteService(repository, mediaService);
    this.eventRegistrationService = new LifeEventRegistrationService(
      repository
    );
    this.eventAttendanceService = new LifeEventAttendanceService(repository);
  }

  async list(query: LifePostListQuery) {
    return this.withMedia(
      await this.withRegistrationSummaries(this.repository.list(query))
    );
  }

  searchSummaries(query: string, limit: number) {
    return this.repository.searchSummaries(query, limit);
  }

  listRecentlyUpdatedSummaries(limit: number) {
    return this.repository.listRecentlyUpdatedSummaries(limit);
  }

  async listPublic(query: LifePostListQuery, locale: ContentLocale) {
    return this.forReaders(await this.list(query), locale);
  }

  countPosts() {
    return this.repository.countPosts();
  }

  countByStatus(status: LifePostStatus) {
    return this.repository.countByStatus(status);
  }

  summarizeEventParticipation() {
    return this.repository.summarizeEventParticipation();
  }

  async listForMember(
    query: LifePostListQuery,
    userId: string | undefined,
    locale: ContentLocale
  ) {
    return withLifePostReadStates(
      this.repository,
      await this.forReaders(await this.listMemberPosts(query, userId), locale),
      userId
    );
  }

  /**
   * The member's active event registrations, newest event first, each as the
   * post the member reads in [locale] with their registration in its
   * summary. Only posts members read are listed: a registration on a post
   * since hidden or archived is not.
   */
  async listEventRegistrationsForMember(
    userId: string,
    query: MemberEventRegistrationListQuery,
    locale: ContentLocale
  ) {
    const page = await this.repository.listActiveRegistrationsForUser(
      userId,
      query
    );
    const posts = await Promise.all(
      page.items.map(({ post, registration }) =>
        withEventRegistrationSummary(this.repository, post, registration)
      )
    );
    return {
      items: await withLifePostReadStates(
        this.repository,
        await this.forReaders(await this.withMedia(posts), locale),
        userId
      ),
      nextCursor: page.nextCursor
    };
  }

  async latestBulletinPublic(
    query: LifeLatestBulletinQuery,
    locale: ContentLocale
  ) {
    const posts = await Promise.all(
      bulletinTypes.map((type) =>
        this.list({
          ...query,
          type,
          limit: 100,
          offset: 0,
          visibility: "public",
          status: "published"
        })
      )
    );
    const latest = selectLatestBulletin(posts.flat());
    return latest ? this.forReader(latest, locale) : null;
  }

  async latestBulletinForMember(
    query: LifeLatestBulletinQuery,
    userId: string,
    locale: ContentLocale
  ) {
    const posts = await Promise.all(
      bulletinTypes.map((type) =>
        this.listMemberPosts({ ...query, type, limit: 100, offset: 0 }, userId)
      )
    );
    const latest = selectLatestBulletin(posts.flat());
    return latest
      ? withLifePostReadState(
          this.repository,
          await this.forReader(latest, locale),
          userId
        )
      : null;
  }

  private async listMemberPosts(query: LifePostListQuery, userId?: string) {
    const [publicPosts, memberPosts] = await Promise.all([
      this.repository.list({
        ...query,
        offset: 0,
        limit: query.offset + query.limit,
        visibility: "public",
        status: "published"
      }),
      this.repository.list({
        ...query,
        offset: 0,
        limit: query.offset + query.limit,
        visibility: "members",
        status: "published"
      })
    ]);
    const posts = await this.withRegistrationSummaries(
      Promise.resolve(
        dedupeAndSortLifePosts(
          [...publicPosts, ...memberPosts],
          query.sort
        ).slice(query.offset, query.offset + query.limit)
      ),
      userId
    );
    return this.withMedia(posts);
  }

  async getById(id: string) {
    const post = await this.repository.getById(id);
    return post
      ? this.withMediaPost(await this.withRegistrationSummary(post))
      : null;
  }

  async getByIdForMember(id: string, locale: ContentLocale) {
    const post = await this.repository.getById(id);
    if (
      !post ||
      post.status !== "published" ||
      !["public", "members"].includes(post.visibility)
    ) {
      return null;
    }
    return this.forReader(
      await this.withMediaPost(await this.withRegistrationSummary(post)),
      locale
    );
  }

  async getByIdForMemberWithRegistration(
    id: string,
    userId: string,
    locale: ContentLocale
  ) {
    const post = await this.repository.getById(id);
    if (
      !post ||
      post.status !== "published" ||
      !["public", "members"].includes(post.visibility)
    ) {
      return null;
    }
    return this.presentForMember(
      await this.withRegistrationSummary(post, userId),
      userId,
      locale
    );
  }

  async create(input: LifePostCreateRequest, actorUserId: string | null) {
    return this.withMediaPost(
      await this.writeService.create(input, actorUserId)
    );
  }

  async update(
    id: string,
    input: LifePostUpdateRequest,
    context: LifePostMutationContext
  ) {
    const post = await this.writeService.update(id, input, context);
    return post ? this.withMediaPost(post) : null;
  }

  async publish(
    id: string,
    input: LifePostPublishRequest,
    context: LifePostMutationContext
  ) {
    const post = await this.writeService.publish(id, input, context);
    return post ? this.withMediaPost(post) : null;
  }

  async unpublish(id: string, context: LifePostMutationContext) {
    const post = await this.writeService.unpublish(id, context);
    return post ? this.withMediaPost(post) : null;
  }

  async submitReview(id: string, context: LifePostMutationContext) {
    const post = await this.writeService.submitReview(id, context);
    return post ? this.withMediaPost(post) : null;
  }

  async returnDraft(id: string, context: LifePostMutationContext) {
    const post = await this.writeService.returnDraft(id, context);
    return post ? this.withMediaPost(post) : null;
  }

  async archive(id: string, context: LifePostMutationContext) {
    const post = await this.writeService.archive(id, context);
    return post ? this.withMediaPost(post) : null;
  }

  async markReadForMember(id: string, userId: string, locale: ContentLocale) {
    const post = await this.repository.getById(id);
    if (
      !post ||
      post.status !== "published" ||
      !["public", "members"].includes(post.visibility)
    ) {
      return null;
    }
    await this.repository.markRead(id, userId);
    return this.getByIdForMemberWithRegistration(id, userId, locale);
  }

  delete(id: string, context: LifePostMutationContext) {
    return this.writeService.delete(id, context);
  }

  listRegistrations(lifePostId: string, query: EventRegistrationListQuery) {
    return this.eventRegistrationService.listRegistrations(lifePostId, query);
  }

  async registerForEvent(
    lifePostId: string,
    user: {
      id: string;
      displayName: string;
      email: string;
    },
    input: EventRegistrationRequest,
    locale: ContentLocale
  ) {
    return this.presentForMember(
      await this.eventRegistrationService.registerForEvent(
        lifePostId,
        user,
        input
      ),
      user.id,
      locale
    );
  }

  createRegistrationForAdmin(
    lifePostId: string,
    input: EventRegistrationAdminCreateRequest,
    actorAdminUserId: string | null
  ) {
    return this.eventRegistrationService.createRegistrationForAdmin(
      lifePostId,
      input,
      actorAdminUserId
    );
  }

  async cancelEventRegistration(
    lifePostId: string,
    userId: string,
    locale: ContentLocale
  ) {
    return this.presentForMember(
      await this.eventRegistrationService.cancelEventRegistration(
        lifePostId,
        userId
      ),
      userId,
      locale
    );
  }

  async updateEventRegistrationForMember(
    lifePostId: string,
    userId: string,
    input: EventRegistrationMemberUpdateRequest,
    locale: ContentLocale
  ) {
    return this.presentForMember(
      await this.eventRegistrationService.updateEventRegistrationForMember(
        lifePostId,
        userId,
        input
      ),
      userId,
      locale
    );
  }

  async checkInEventRegistrationForMember(
    lifePostId: string,
    userId: string,
    locale: ContentLocale
  ) {
    return this.presentForMember(
      await this.eventAttendanceService.checkInForMember(lifePostId, userId),
      userId,
      locale
    );
  }

  createOrRotateEventCheckInCode(
    lifePostId: string,
    input: EventCheckInCodeCreateRequest,
    actorAdminUserId?: string | null
  ) {
    return this.eventAttendanceService.createOrRotateCheckInCode(
      lifePostId,
      input,
      actorAdminUserId
    );
  }

  async checkInEventRegistrationWithCode(
    rawCode: string,
    userId: string,
    locale: ContentLocale
  ) {
    const { post, registration } =
      await this.eventAttendanceService.checkInWithCode(rawCode, userId);
    return {
      post: await this.presentForMember(post, userId, locale),
      registration
    };
  }

  updateRegistration(
    lifePostId: string,
    registrationId: string,
    input: EventRegistrationUpdateRequest,
    actorAdminUserId?: string | null
  ) {
    return this.eventRegistrationService.updateRegistration(
      lifePostId,
      registrationId,
      input,
      actorAdminUserId
    );
  }

  exportRegistrationsCsv(lifePostId: string) {
    return this.eventRegistrationService.exportRegistrationsCsv(lifePostId);
  }

  private async withRegistrationSummaries<T extends LifePost>(
    postsPromise: Promise<T[]>,
    userId?: string
  ): Promise<T[]> {
    const posts = await postsPromise;
    return Promise.all(
      posts.map((post) => this.withRegistrationSummary(post, userId))
    );
  }

  private async withRegistrationSummary<T extends LifePost>(
    post: T,
    userId?: string
  ): Promise<T> {
    const myRegistration = userId
      ? await this.repository.getActiveRegistrationForUser(post.id, userId)
      : null;
    return withEventRegistrationSummary(this.repository, post, myRegistration);
  }

  // The member's view of a post whose registration summary is built.
  private async presentForMember(
    post: LifePost,
    userId: string,
    locale: ContentLocale
  ) {
    return withLifePostReadState(
      this.repository,
      await this.forReader(await this.withMediaPost(post), locale),
      userId
    );
  }

  private forReaders(posts: LifePost[], locale: ContentLocale) {
    return Promise.all(posts.map((post) => this.forReader(post, locale)));
  }

  private forReader(post: LifePost, locale: ContentLocale) {
    return toLocalizedPublicLifePost(this.localizations, post, locale);
  }

  private async withMedia<T extends LifePost>(posts: T[]): Promise<T[]> {
    const assets = await this.mediaService.findPublicByIds(
      posts.flatMap((post) => (post.imageMediaId ? [post.imageMediaId] : []))
    );
    return posts.map((post) => ({
      ...post,
      imageUrl: post.imageMediaId
        ? (assets.get(post.imageMediaId)?.url ?? null)
        : null
    }));
  }

  private async withMediaPost<T extends LifePost>(post: T): Promise<T> {
    return (await this.withMedia([post]))[0]!;
  }
}
