/**
 * Asset exposed by Discord's OAuth2 application assets endpoint.
 */
export interface DiscordAsset {
  /** Discord snowflake identifying the asset. */
  id: string;
  /** Discord asset type. */
  type: number;
  /** Name used to identify the asset in Rich Presence. */
  name: string;
}

/**
 * Lists an application's Discord assets and builds their CDN paths.
 */
export class DiscordAssetsService {
  private readonly assetsUrl: string;
  private assetsPromise?: Promise<DiscordAsset[]>;
  private assets?: DiscordAsset[];

  /**
   * Creates an asset service for a Discord application.
   * @param appId The application's Discord snowflake as a string.
   */
  constructor(private readonly appId: string) {
    if (!appId.trim()) {
      throw new Error("A Discord application ID is required.");
    }

    this.assetsUrl = `https://discord.com/api/v9/oauth2/applications/${encodeURIComponent(appId)}/assets?nocache=true`;
  }

  /**
   * Loads and lists the application's assets.
   * @returns The application's Discord assets.
   */
  async list(): Promise<DiscordAsset[]> {
    return this.ensureAssets();
  }

  /**
   * Builds the CDN URL for an asset ID.
   * @param assetId The asset's Discord snowflake.
   * @param size The requested CDN image size.
   * @returns The relative Discord CDN URL.
   */
  async getAssetUrlById(assetId: string, size: number): Promise<string> {
    await this.ensureAssets();
    this.validateAssetId(assetId);
    this.validateSize(size);

    return `/app-assets/${encodeURIComponent(this.appId)}/${encodeURIComponent(assetId)}.png?size=${size}`;
  }

  /**
   * Loads the assets when needed, then finds one by name and returns its absolute CDN URL.
   * @param name The asset name returned by Discord.
   * @param size The requested CDN image size.
   * @returns The asset URL.
   */
  async getAssetUrlByName(name: string, size: number): Promise<string> {
    const assets = await this.ensureAssets();
    this.validateSize(size);
    const asset = assets.find((candidate) => candidate.name === name);

    if (!asset) {
      throw new Error(`Discord asset "${name}" was not found.`);
    }

    return `https://cdn.discordapp.com${await this.getAssetUrlById(asset.id, size)}`;
  }

  /**
   * Reuses the loaded assets or starts the single shared request for them.
   * @returns The application's Discord assets.
   */
  private ensureAssets(): Promise<DiscordAsset[]> {
    if (this.assets) {
      return Promise.resolve(this.assets);
    }

    this.assetsPromise ??= this.loadAssets();
    return this.assetsPromise;
  }

  /**
   * Downloads and validates the application's asset list.
   * @returns The loaded application's Discord assets.
   */
  private async loadAssets(): Promise<DiscordAsset[]> {
    const response = await fetch(this.assetsUrl);

    if (!response.ok) {
      throw new Error(`Discord assets request failed with status ${response.status}.`);
    }

    const assets: unknown = await response.json();

    if (!Array.isArray(assets) || !assets.every(DiscordAssetsService.isAsset)) {
      throw new Error("Discord returned an invalid assets response.");
    }

    this.assets = assets;
    return assets;
  }

  /**
   * Checks whether a value has the shape returned by Discord's assets endpoint.
   * @param value The value to inspect.
   * @returns Whether the value is a Discord asset.
   */
  private static isAsset(value: unknown): value is DiscordAsset {
    if (typeof value !== "object" || value === null) {
      return false;
    }

    const asset = value as Record<string, unknown>;
    return typeof asset["id"] === "string"
      && typeof asset["type"] === "number"
      && typeof asset["name"] === "string";
  }

  /**
   * Validates an asset ID before putting it in a CDN path.
   * @param assetId The asset ID to validate.
   */
  private validateAssetId(assetId: string): void {
    if (!assetId.trim()) {
      throw new Error("A Discord asset ID is required.");
    }
  }

  /**
   * Validates a CDN image size.
   * @param size The requested image size.
   */
  private validateSize(size: number): void {
    if (!Number.isInteger(size) || size <= 0) {
      throw new Error("The asset size must be a positive integer.");
    }
  }
}
