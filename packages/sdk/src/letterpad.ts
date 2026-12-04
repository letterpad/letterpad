import { ArrayElement } from "./array-element";
import {
  handleAuthorErrors,
  handlePostErrors,
  handlePostsErrors,
  handleSettingsErrors,
  handleSitemapErrors,
  handleTagsErrors,
  handleFeedErrors,
} from "./errors.js";
import { getSdk, PostFilters, PostsQuery } from "./graphql.js";
import { createRequester } from "./requester.js";

export interface LetterpadServerOptions {
  url: string;
  token: string;
  host?: string;
}

export interface LetterpadSdkOptions {
  letterpadServer: LetterpadServerOptions;
}

/** Public identity for the publication selected by the request host. */
export interface PublicationInfo {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  site_url: string;
}

export class Letterpad {
  public sdk: ReturnType<typeof getSdk>;
  private request: ReturnType<typeof createRequester>;
  constructor(options: LetterpadSdkOptions) {
    this.request = createRequester(options);
    this.sdk = getSdk(this.request);
  }

  /**
   * Return the publication selected by the request's host/identifier.
   * This is additive: older consumers can keep using getAuthor() for the
   * publication owner, which remains a writer profile rather than site brand.
   */
  async getPublication(): Promise<PublicationInfo | null> {
    const response = await this.request(
      `query publication { publication { id name slug owner_id site_url } }`,
      {},
    );
    return response?.publication ?? null;
  }

  async listPosts(tagSlug?: string, page?: number) {
    const postResult = await this.sdk.posts({
      tagSlug,
      page,
    });
    const posts = postResult.posts;

    handlePostsErrors(posts);
    for (const row of posts.rows) {
      handleTagsErrors(row.tags);
      handleAuthorErrors(row.author);
    }

    type RawRow = ArrayElement<typeof posts.rows>;
    type Row = RawRow & {
      tags?: RawRow["tags"] & { __typename: "TagsNode" };
    } & { author?: RawRow["author"] & { __typename: "Author" } };
    return posts as PostsQuery["posts"] & { __typename: "PostsNode" } & {
      rows: Row[];
    };
  }

  async getPost(slugOrOptions: string | PostFilters) {
    const options =
      typeof slugOrOptions === "string"
        ? { slug: slugOrOptions }
        : slugOrOptions;
    const postResponse = await this.sdk.post({ filters: options });
    handlePostErrors(postResponse.post);
    handleTagsErrors(postResponse.post.tags);
    handleAuthorErrors(postResponse.post.author);
    return postResponse.post;
  }

  async listTags() {
    const tagsResponse = await this.sdk.tags();
    handleTagsErrors(tagsResponse.tags);
    return tagsResponse.tags;
  }

  async getSitemap() {
    const sitemapResponse = await this.sdk.sitemap();
    handleSitemapErrors(sitemapResponse.sitemap);
    return sitemapResponse.sitemap;
  }

  async getSettings() {
    const settingsResponse = await this.sdk.settings();
    handleSettingsErrors(settingsResponse.settings);
    return settingsResponse.settings;
  }

  async getAuthor() {
    const authorResponse = await this.sdk.me();
    handleAuthorErrors(authorResponse.me);
    return authorResponse.me;
  }

  async getFeed() {
    const feedResponse = await this.sdk.feed();
    handleFeedErrors(feedResponse.feed);
    return feedResponse.feed;
  }
  async getMeAndSetting() {
    const response = await this.sdk.meAndSettings();
    handleAuthorErrors(response.me);
    handleSettingsErrors(response.settings);
    const publication = await this.getPublication();
    return { me: response.me, settings: response.settings, publication };
  }
  async getPostPage(slugOrOptions: string | PostFilters) {
    const options =
      typeof slugOrOptions === "string"
        ? { slug: slugOrOptions }
        : slugOrOptions;
    const response = await this.sdk.postPage({ filters: options });
    handlePostErrors(response.post);
    handleAuthorErrors(response.me);
    handleSettingsErrors(response.settings);
    return {
      me: response.me,
      settings: response.settings,
      post: response.post,
    };
  }
  async getRelatedPosts({ post_id }: { post_id: string }) {
    const response = await this.sdk.relatedPosts({ filters: { post_id } });
    handlePostsErrors(response.relatedPosts);
    return response.relatedPosts;
  }
}
