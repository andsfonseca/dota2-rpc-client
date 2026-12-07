import {
  DiscordAsset,
  DiscordAssetsService,
} from "./discord-assets.service";

/** Hero Asset Interface. */
export interface DotaHero {
  /** Base Discord asset ID. */
  name: string;
  /** Variant Discord asset ID when this hero has a variant. */
  nameVariant?: string;
  /** Localized Dota NPC name. */
  npcName: string;
  /** Variant index: zero for the base asset, one for `_2`, and so on. */
  index: number;
  /** CDN URL for the Discord asset. */
  assetUrl: string;
}

/* Status/Items Asset Interface. */
export interface DotaItem {
  /** Discord asset ID. */
  name: string;
  /** Discord asset name used by the native client. */
  itemName: string;
  /** CDN URL for the Discord asset. */
  assetUrl: string;
}

/** Neutral Asset Interface */
export interface DotaNeutral {
  /** Discord asset ID. */
  name: string;
  /** Dota NPC name. */
  npcName: string;
  /** CDN URL for the Discord asset. */
  assetUrl: string;
}

/** Game Information Data */
export interface DotaPlayingInfo {
  /** Text used when the hero level is omitted. */
  playingAsHero: string;
  /** Text used when the hero level is included. */
  playingAsHeroWithLevel: string;
  /** Text used for the KDA state. */
  kda: string;
  /** Text used for the large artwork tooltip. */
  goldLastHitDenies: string;
  /** Text used when the player is smoked. */
  smoked: string;
  /** Text used when the player has Aegis. */
  aegis: string;
  /** Text used when the player has Aghanim's scepter. */
  hasScepter: string;
  /** Text used when the player has both Aghanim's items. */
  hasScepterAndShard: string;
  /** Text used when the player has Aghanim's shard. */
  hasShard: string;
}

/** Match Information */
export interface DotaMatchInfo {
  /** Neutral net-worth state. */
  netWorth: string;
  /** Match ID text with an ID placeholder. */
  infoId: string;
}

/** Map Information */
export interface DotaCustomMap {
  /** Map key received from Game State Integration. */
  name: string;
  /** Localized activity text displayed for the map. */
  label: string;
}

/** JSON Language Interface */
interface DotaLanguageFile {
  APP?: {
    /** Activity messages displayed by Rich Presence. */
    ACTIVITY_MESSAGES?: {
      /** Spectator activity descriptions. */
      SPECTATOR?: {
        COACH?: unknown;
        WATCH?: unknown;
      };
      /** Player activity descriptions and asset hover text. */
      PLAYER?: {
        PLAYING_AS_HERO?: unknown;
        PLAYING_AS_HERO_WITH_LEVEL?: unknown;
        KDA?: unknown;
        GOLD_LH_DN?: unknown;
        SMOKED?: unknown;
        AEGIS?: unknown;
        HAS_SCEPTER?: unknown;
        HAS_SCEPTER_AND_SHARD?: unknown;
        HAS_SHARD?: unknown;
      };
      /** Localized labels for supported game states. */
      GAMESTATES?: Record<string, unknown>;
      /** Match state and match ID messages. */
      MATCH?: {
        INFO_ID?: unknown;
        NET_WORTH?: unknown;
      };
    };
  };
  DOTA_2?: {
    /** Localized hero names, including persona variants. */
    HEROES?: Record<string, unknown>;
    /** Registered custom map activity messages. */
    CUSTOM_MAP?: Record<string, unknown>;
    /** Neutral asset keys used by spectator activities. */
    NEUTRALS?: unknown;
  };
}

/** Github File. */
interface GithubFile {
  /** File name returned by the contents endpoint. */
  name?: unknown;
}

/** Loads Dota 2 assets and translations used by Rich Presence. */
export class DotaAssetsService extends DiscordAssetsService {
  /** Discord application ID used by Dota 2 RPC. */
  static readonly appId = "963884877428711434";

  private readonly githubLanguagesUrl =
    "https://api.github.com/repos/andsfonseca/dota2-rpc-client/contents/lang";
  private readonly languageBaseUrl =
    "https://raw.githubusercontent.com/andsfonseca/dota2-rpc-client/refs/heads/master/lang";
  private languageListPromise?: Promise<string[]>;
  private readonly languagePromises = new Map<string, Promise<DotaLanguageFile>>();
  private readonly assetSize = 256;

  /** Creates a Dota asset service for the public Discord application. */
  constructor() {
    super(DotaAssetsService.appId);
  }

  /** Lists translation files available in the GitHub repository.
   * @returns Locale names such as `en-us` and `pt-br`.
   */
  async listLanguages(): Promise<string[]> {
    if (this.languageListPromise) {
      return this.languageListPromise;
    }

    this.languageListPromise = this.loadLanguages();
    return this.languageListPromise;
  }

  /** Lists heroes represented by Discord assets.
   * @param locale Translation locale used for hero names.
   * @returns Heroes and their variant asset URLs.
   */
  async listHeroes(locale = "en-us"): Promise<DotaHero[]> {
    const [assets, language] = await Promise.all([
      this.list(),
      this.getLanguage(locale),
    ]);
    const heroes = language.DOTA_2?.HEROES ?? {};

    return Promise.all(
      assets
        .filter((asset) => asset.name.startsWith("npc_dota_hero_"))
        .map(async (asset) => {
          const { baseName, index } = DotaAssetsService.getVariant(asset.name);
          const npcName = DotaAssetsService.getRequiredString(
            heroes[asset.name] ?? heroes[baseName],
            baseName,
          );

          return {
            name: baseName,
            ...(index > 0 ? { nameVariant: asset.name } : {}),
            npcName,
            index,
            assetUrl: await this.getAssetUrl(asset),
          };
        }),
    );
  }

  /** Lists item and status-effect assets used.
   * @returns Items and their Discord asset URLs.
   */
  async listItems(): Promise<DotaItem[]> {
    const assets = await this.list();

    return Promise.all(
      assets
        .filter((asset) => !asset.name.startsWith("npc_dota_"))
        .filter((asset) => !asset.name.endsWith("_default"))
        .map(async (asset) => ({
          name: asset.name,
          itemName: asset.name,
          assetUrl: await this.getAssetUrl(asset),
        })),
    );
  }

  /** Lists neutral units assets.
   * @returns Neutral units and their Discord asset URLs.
   */
  async listNeutrals(): Promise<DotaNeutral[]> {
    const assets = await this.list();

    return Promise.all(
      assets
        .filter((asset) => asset.name.startsWith("npc_dota_neutral_"))
        .map(async (asset) => ({
          name: asset.name,
          npcName: asset.name,
          assetUrl: await this.getAssetUrl(asset),
        })),
    );
  }

  /** Gets localized text used for the coaching activity.
   * @param locale Translation locale.
   * @returns Coaching activity text.
   */
  async getCoachInfo(locale = "en-us"): Promise<string> {
    const language = await this.getLanguage(locale);
    return DotaAssetsService.getRequiredString(
      language.APP?.ACTIVITY_MESSAGES?.SPECTATOR?.COACH,
      "COACH",
    );
  }

  /** Gets localized text used for the watching activity.
   * @param locale Translation locale.
   * @returns Watching activity text.
   */
  async getWatchingInfo(locale = "en-us"): Promise<string> {
    const language = await this.getLanguage(locale);
    return DotaAssetsService.getRequiredString(
      language.APP?.ACTIVITY_MESSAGES?.SPECTATOR?.WATCH,
      "WATCH",
    );
  }

  /** Gets localized texts used for the playing activity.
   * @param locale Translation locale.
   * @returns Playing activity texts.
   */
  async getPlayingInfo(locale = "en-us"): Promise<DotaPlayingInfo> {
    const language = await this.getLanguage(locale);
    const player = language.APP?.ACTIVITY_MESSAGES?.PLAYER;
    return {
      playingAsHero: DotaAssetsService.getRequiredString(
        player?.PLAYING_AS_HERO,
        "PLAYING_AS_HERO",
      ),
      playingAsHeroWithLevel: DotaAssetsService.getRequiredString(
        player?.PLAYING_AS_HERO_WITH_LEVEL,
        "PLAYING_AS_HERO_WITH_LEVEL",
      ),
      kda: DotaAssetsService.getRequiredString(player?.KDA, "KDA"),
      goldLastHitDenies: DotaAssetsService.getRequiredString(
        player?.GOLD_LH_DN,
        "GOLD_LH_DN",
      ),
      smoked: DotaAssetsService.getRequiredString(player?.SMOKED, "SMOKED"),
      aegis: DotaAssetsService.getRequiredString(player?.AEGIS, "AEGIS"),
      hasScepter: DotaAssetsService.getRequiredString(
        player?.HAS_SCEPTER,
        "HAS_SCEPTER",
      ),
      hasScepterAndShard: DotaAssetsService.getRequiredString(
        player?.HAS_SCEPTER_AND_SHARD,
        "HAS_SCEPTER_AND_SHARD",
      ),
      hasShard: DotaAssetsService.getRequiredString(player?.HAS_SHARD, "HAS_SHARD"),
    };
  }

  /** Gets localized match texts used by spectator activities.
   * @param locale Translation locale.
   * @returns Match texts used by the preview.
   */
  async getMatchInfo(locale = "en-us"): Promise<DotaMatchInfo> {
    const language = await this.getLanguage(locale);
    const match = language.APP?.ACTIVITY_MESSAGES?.MATCH;
    return {
      netWorth: DotaAssetsService.getRequiredString(match?.NET_WORTH, "NET_WORTH"),
      infoId: DotaAssetsService.getRequiredString(match?.INFO_ID, "INFO_ID"),
    };
  }

  /** Lists localized game-state labels from the translation file.
   * @param locale Translation locale.
   * @returns A map of game-state IDs to localized labels.
   */
  async listGameStates(locale = "en-us"): Promise<Record<string, string>> {
    const language = await this.getLanguage(locale);
    return DotaAssetsService.getStringRecord(
      language.APP?.ACTIVITY_MESSAGES?.GAMESTATES,
      "GAMESTATES",
    );
  }

  /** Lists localized custom maps. Workshop Maps don't appear here.
   * @param locale Translation locale.
   * @returns Registered custom maps from the language file.
   */
  async listCustomMaps(locale = "en-us"): Promise<DotaCustomMap[]> {
    const language = await this.getLanguage(locale);
    const maps = language.DOTA_2?.CUSTOM_MAP ?? {};

    return Object.entries(maps)
      .filter(([name, label]) => name !== "WORKSHOP" && typeof label === "string")
      .map(([name, label]) => ({ name, label: label as string }));
  }

  /** Loads and validates the GitHub language directory.
   * @returns Available locale names.
   */
  private async loadLanguages(): Promise<string[]> {
    const response = await fetch(this.githubLanguagesUrl, {
      headers: { Accept: "application/vnd.github+json" },
    });

    if (!response.ok) {
      throw new Error(`GitHub languages request failed with status ${response.status}.`);
    }

    const files: unknown = await response.json();
    if (!Array.isArray(files)) {
      throw new Error("GitHub returned an invalid languages response.");
    }

    const languages = files
      .filter((file): file is GithubFile =>
        typeof file === "object" && file !== null && "name" in file,
      )
      .map((file) => file.name)
      .filter((name): name is string => typeof name === "string")
      .filter((name) => name.endsWith(".json"))
      .map((name) => name.slice(0, -5).toLowerCase())
      .sort();

    if (languages.length === 0) {
      throw new Error("GitHub returned no Dota 2 language files.");
    }

    return languages;
  }

  /** Loads one translation file from GitHub.
   * @param locale Translation locale.
   * @returns Parsed translation file.
   */
  async getLanguage(locale = "en-us"): Promise<DotaLanguageFile> {
    const normalizedLocale = DotaAssetsService.normalizeLocale(locale);
    const existingPromise = this.languagePromises.get(normalizedLocale);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = this.loadLanguage(normalizedLocale);
    this.languagePromises.set(normalizedLocale, promise);
    return promise;
  }

  /** Downloads and validates one translation file.
   * @param locale Normalized translation locale.
   * @returns Parsed translation file.
   */
  private async loadLanguage(locale: string): Promise<DotaLanguageFile> {
    const languages = await this.listLanguages();
    if (!languages.includes(locale)) {
      throw new Error(`Dota 2 language "${locale}" was not found.`);
    }

    const response = await fetch(`${this.languageBaseUrl}/${locale}.json`);
    if (!response.ok) {
      throw new Error(`Dota 2 language request failed with status ${response.status}.`);
    }

    const language: unknown = await response.json();
    if (typeof language !== "object" || language === null) {
      throw new Error("Dota 2 returned an invalid language response.");
    }

    return language as DotaLanguageFile;
  }

  /** Builds a CDN URL for a loaded asset.
   * @param asset Discord asset.
   * @returns Absolute CDN URL.
   */
  private getAssetUrl(asset: DiscordAsset): Promise<string> {
    return this.getAssetUrlByName(asset.name, this.assetSize);
  }

  /** Splits a hero asset name into base name and variant index.
   * @param assetName Discord hero asset name.
   * @returns Base name and variant index.
   */
  private static getVariant(assetName: string): { baseName: string; index: number } {
    const match = assetName.match(/^(.*?)(?:_(\d+))?$/);
    const baseName = match?.[1] ?? assetName;
    const index = match?.[2] ? Number(match[2]) - 1 : 0;
    return { baseName, index };
  }

  /** Normalizes a locale to the repository filename format.
   * @param locale Locale supplied by a caller.
   * @returns Lowercase hyphenated locale.
   */
  private static normalizeLocale(locale: string): string {
    return locale.trim().toLowerCase().replaceAll("_", "-");
  }

  /** Reads a required translation value.
   * @param value Unknown translation value.
   * @param key Translation key used in the error.
   * @returns String translation.
   */
  private static getRequiredString(value: unknown, key: string): string {
    if (typeof value !== "string" || !value) {
      throw new Error(`Dota 2 translation "${key}" was not found.`);
    }
    return value;
  }

  /** Validates a translation object containing string values.
   * @param value translation value.
   * @param key Translation key used in the error.
   * @returns String translation map.
   */
  private static getStringRecord(value: unknown, key: string): Record<string, string> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error(`Dota 2 translation "${key}" was not found.`);
    }

    const entries = Object.entries(value);
    if (!entries.every(([, entryValue]) => typeof entryValue === "string")) {
      throw new Error(`Dota 2 translation "${key}" is invalid.`);
    }

    return Object.fromEntries(entries) as Record<string, string>;
  }
}
