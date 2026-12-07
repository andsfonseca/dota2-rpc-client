import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  Renderer2,
  ViewChild,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { CodeWithClipboardComponent } from "src/app/components/code-with-clipboard/code-with-clipboard.component";
import {
  Activity,
  RichPresencePreviewComponent,
} from "src/app/components/rich-presence-preview/rich-presence-preview.component";
import {
  DotaAssetsService,
  DotaCustomMap,
  DotaHero,
  DotaItem,
  DotaMatchInfo,
  DotaNeutral,
  DotaPlayingInfo,
} from "src/app/services/dota-assets.service";

type PreviewActivityType = "playing" | "watching" | "coaching";
type PreviewGameState = "HERO_SELECTION" | "STRATEGY_TIME" | "PRE_GAME" | "GAME";

interface PreviewForm {
  activityType: PreviewActivityType;
  heroName: string;
  mapName: string;
  gameState: PreviewGameState;
  level: number;
  kills: number;
  deaths: number;
  assists: number;
  gold: number;
  lastHits: number;
  denies: number;
}

interface PreviewLanguageData {
  watching: string;
  coaching: string;
  playing: DotaPlayingInfo;
  match: DotaMatchInfo;
  heroes: DotaHero[];
  customMaps: DotaCustomMap[];
  gameStates: Record<string, string>;
}

@Component({
  selector: "app-root",
  templateUrl: "./index.component.html",
  styleUrls: ["./index.component.scss"],
  host: {
    id: "wrapper",
  },
  standalone: true,
  imports: [CodeWithClipboardComponent, FormsModule, RichPresencePreviewComponent],
})
export class IndexComponent implements AfterViewInit, OnDestroy, OnInit {
  constructor(private readonly renderer: Renderer2) {}

  /**
   * Reference to the intro section of the page.
   */
  @ViewChild("intro") private introElement!: ElementRef<HTMLElement>;
  /**
   * Reference to the next section of the page.
   */
  @ViewChild("next") private nextElement!: ElementRef<HTMLElement>;
  /**
   * Reference to the install section of the page.
   */
  @ViewChild("install") private installElement!: ElementRef<HTMLElement>;
  /**
   * Reference to the Rich Presence preview section.
   */
  @ViewChild("preview") private previewElement!: ElementRef<HTMLElement>;
  /**
   * The last scroll position.
   */
  private lastScrollTop: number = 0;
  /**
   * A flag indicating whether a scroll snap animation is running.
   */
  private isSnapping = false;

  /**
   * Workaround timer that releases the snapping lock when `scrollend` never fires.
   */
  private snapTimeout?: number;

  /**
   * Observer for layout changes
   */
  private resizeObserver?: ResizeObserver;

  /**
   * Workaround for the wheel listener when the component is destroyed.
   */
  private removeWheelListener?: () => void;
  /**
   * The currently active download tab.
   */
  activeTab: "windows" | "linux" = "windows";

  /** Service used to load live assets and activity text for the preview. */
  private readonly dotaAssetsService = new DotaAssetsService();

  /**
   * Values controlled by the Rich Presence preview form.
   */
  form: PreviewForm = {
    activityType: "playing",
    heroName: "npc_dota_hero_juggernaut",
    mapName: "normal",
    gameState: "GAME",
    level: 25,
    kills: 12,
    deaths: 3,
    assists: 8,
    gold: 5420,
    lastHits: 184,
    denies: 12,
  };

  /** Available Heors */
  heroes: DotaHero[] = [];

  /** Available Items and status effects. */
  items: DotaItem[] = [];

  /** Auxiliar to Item Assets. */
  private itemAssets: DotaItem[] = [];

  /** Selected Items. */
  selectedItems = [""];

  /** Random match ID. */
  previewMatchId = this.createMatchId();

  /** Available languages . */
  languages: string[] = [];

  /** Available Custom maps */
  customMaps: DotaCustomMap[] = [];

  /** Currently selected translation language. */
  selectedLanguage = "en-us";

  /** Game states used */
  readonly gameStateOptions: PreviewGameState[] = [
    "HERO_SELECTION",
    "STRATEGY_TIME",
    "PRE_GAME",
    "GAME",
  ];

  /** Localized game-state labels used by the selector and preview. */
  gameStates: Record<string, string> = {};

  /** Neutral assets used by spectator activities. */
  private neutrals: DotaNeutral[] = [];
  /** Localized player activity messages. */
  private playingInfo?: DotaPlayingInfo;
  /** Localized match messages used by spectator activities. */
  private matchInfo?: DotaMatchInfo;
  /** Localized text shown for the watching activity. */
  private watchingInfo = "";
  /** Localized text shown for the coaching activity. */
  private coachingInfo = "";
  /** URL of the Discord artwork used for the watching activity. */
  private watchingImageUrl = "";
  /** URL of the Discord artwork used for the coaching activity. */
  private coachingImageUrl = "";
  /** Start timestamp displayed by activities that are already in progress. */
  private readonly previewStartedAt = Math.floor(Date.now() / 1000) - 18 * 60;
  /** End timestamp displayed by activities in the pre-game state. */
  private readonly previewPreGameEnd = Math.floor(Date.now() / 1000) + 5 * 60;
  /** Counter used to ignore stale language requests. */
  private languageRequestId = 0;

  /** Whether localized preview data is currently being downloaded. */
  isLanguageLoading = false;

  /** Labels for the item/status-effect assets exposed by the Discord application. */
  readonly itemLabels: Record<string, string> = {
    smoke_of_deceit: "Smoke of Deceit",
    aegis_of_the_immortal: "Aegis of the Immortal",
    aghanims_scepter: "Aghanim's Scepter",
    aghanims_shard: "Aghanim's Shard",
    aghanims_scepter_2: "Aghanim's Scepter + Shard",
  };

  /** Item priority used by DotaService.cpp for display and selection. */
  readonly itemOrder = [
    "smoke_of_deceit",
    "aegis_of_the_immortal",
    "aghanims_scepter_2",
    "aghanims_scepter",
    "aghanims_shard",
  ];

  /** Error shown when live preview data cannot be loaded. */
  previewError?: string;

  /** Loads Dota assets and activity messages used by the preview form. */
  async ngOnInit(): Promise<void> {
    try {
      const [languages, items, neutrals, assets] = await Promise.all([
        this.dotaAssetsService.listLanguages(),
        this.dotaAssetsService.listItems(),
        this.dotaAssetsService.listNeutrals(),
        this.dotaAssetsService.list(),
      ]);
      const watchingAsset = assets.find((asset) => asset.name === "watching_default");
      const coachingAsset = assets.find((asset) => asset.name === "coaching_default");

      if (!watchingAsset || !coachingAsset || neutrals.length === 0) {
        this.previewError = "Preview data is incomplete.";
        return;
      }

      this.languages = languages;
      this.itemAssets = items
        .filter((item) => this.itemLabels[item.itemName])
        .sort((first, second) => this.itemOrder.indexOf(first.itemName) - this.itemOrder.indexOf(second.itemName));
      this.items = this.itemAssets.filter((item) => item.itemName !== "aghanims_scepter_2");
      this.neutrals = neutrals;
      this.watchingImageUrl = await this.dotaAssetsService.getAssetUrlByName(
        watchingAsset.name,
        256,
      );
      this.coachingImageUrl = await this.dotaAssetsService.getAssetUrlByName(
        coachingAsset.name,
        256,
      );
      this.applyPreviewLanguage(await this.loadPreviewLanguage(this.selectedLanguage));
    } catch (error) {
      this.previewError = "Unable to load preview data.";
      console.error(this.previewError, error);
    }
  }

  /** Changes the activity type and creates a new spectator match ID.
   * @param activityType The activity selected in the form.
   */
  setActivityType(activityType: PreviewActivityType): void {
    this.form.activityType = activityType;
    this.previewMatchId = this.createMatchId();
  }

  /** Loads localized preview messages, heroes, maps, and game states.
   * @param locale The language to load.
   */
  async setLanguage(locale: string): Promise<void> {
    const previousLanguage = this.selectedLanguage;
    const requestId = ++this.languageRequestId;
    this.selectedLanguage = locale;
    this.isLanguageLoading = true;

    try {
      const data = await this.loadPreviewLanguage(locale);
      if (requestId !== this.languageRequestId) {
        return;
      }

      this.applyPreviewLanguage(data);
    } catch (error) {
      if (requestId !== this.languageRequestId) {
        return;
      }

      this.selectedLanguage = previousLanguage;
      this.previewError = "Unable to load the selected language.";
      console.error(this.previewError, error);
    } finally {
      if (requestId === this.languageRequestId) {
        this.isLanguageLoading = false;
      }
    }
  }

  /** Builds the activity currently selected in the preview form. */
  get previewActivity(): Activity | undefined {
    if (
      !this.playingInfo ||
      !this.matchInfo ||
      !this.heroes.length ||
      !this.neutrals.length ||
      !Object.keys(this.gameStates).length
    ) {
      return undefined;
    }

    if (this.form.activityType === "watching") {
      return this.createSpectatorActivity(
        this.watchingInfo,
        this.watchingImageUrl,
        false,
      );
    }

    if (this.form.activityType === "coaching") {
      return this.createSpectatorActivity(
        this.coachingInfo,
        this.coachingImageUrl,
        true,
      );
    }

    const hero = this.heroes.find((candidate) => this.getHeroAssetName(candidate) === this.form.heroName);
    if (!hero) {
      return undefined;
    }

    if (this.form.gameState === "HERO_SELECTION") {
      const neutral = this.neutrals[3] ?? this.neutrals[0];
      return {
        name: "Dota 2 RPC",
        type: "Playing",
        details: this.gameStates["HERO_SELECTION_ALT"],
        state: this.gameStates["HERO_SELECTION"],
        assets: { large_image: neutral.assetUrl },
      };
    }

    if (this.form.gameState === "STRATEGY_TIME") {
      return {
        name: "Dota 2 RPC",
        type: "Playing",
        details: this.replaceTokens(this.playingInfo.playingAsHero, {
          "{{NAME}}": hero.npcName,
        }),
        state: this.gameStates["STRATEGY_TIME"],
        assets: { large_image: hero.assetUrl, large_text: hero.npcName },
      };
    }

    const details = this.replaceTokens(this.playingInfo.playingAsHeroWithLevel, {
      "{{NAME}}": hero.npcName,
      "{{LEVEL}}": this.form.level,
    });
    const selectedItem = this.getSelectedItem();
    const customMap = this.customMaps.find((map) => map.name === this.form.mapName);
    const state = customMap
      ? customMap.label
      : this.replaceTokens(this.playingInfo.kda, {
          "{{KILL}}": this.form.kills,
          "{{DEATH}}": this.form.deaths,
          "{{ASSIST}}": this.form.assists,
        });

    return {
      name: "Dota 2 RPC",
      type: "Playing",
      details,
      state,
      timestamps: this.form.gameState === "PRE_GAME"
        ? { end: this.previewPreGameEnd }
        : { start: this.previewStartedAt },
      assets: {
        large_image: hero.assetUrl,
        large_text: this.replaceTokens(this.playingInfo.goldLastHitDenies, {
          "{{GOLD}}": this.form.gold,
          "{{LH}}": this.form.lastHits,
          "{{DN}}": this.form.denies,
        }),
        ...(selectedItem
          ? {
              small_image: selectedItem.assetUrl,
              small_text: this.getItemText(selectedItem.itemName),
            }
          : {}),
      },
    };
  }

  /** Checks whether an item is selected in the playing form. @param itemName The item asset name. */
  isItemSelected(itemName: string): boolean {
    return this.selectedItems.includes(itemName);
  }

  /** Updates an item checkbox selection. @param itemName The item asset name. @param checked Whether the checkbox is selected. */
  setItemSelected(itemName: string, checked: boolean): void {
    if (checked && !this.selectedItems.includes(itemName)) {
      this.selectedItems = [...this.selectedItems, itemName];
      return;
    }

    this.selectedItems = this.selectedItems.filter((selected) => selected !== itemName);
  }

  /** Gets the Discord asset key used by a hero or one of its variants.
   * @param hero The hero asset.
   * @returns The base or variant asset key.
   */
  getHeroAssetName(hero: DotaHero): string {
    return hero.nameVariant ?? hero.name;
  }

  /** Gets the item shown as the small Rich Presence asset using the native client priority. */
  private getSelectedItem(): DotaItem | undefined {
    if (this.isItemSelected("aghanims_scepter") && this.isItemSelected("aghanims_shard")) {
      return this.itemAssets.find((item) => item.itemName === "aghanims_scepter_2");
    }

    const priority = [
      "smoke_of_deceit",
      "aegis_of_the_immortal",
      "aghanims_scepter",
      "aghanims_shard",
    ];
    const selectedName = priority.find((itemName) => itemName && this.isItemSelected(itemName));
    return this.itemAssets.find((item) => item.itemName === selectedName);
  }

  /** Gets the localized hover text for a selected item or effect.
   * @param itemName The selected asset name.
   * @returns The localized asset hover text.
   */
  private getItemText(itemName: string): string {
    if (!this.playingInfo) {
      return this.itemLabels[itemName];
    }

    switch (itemName) {
      case "smoke_of_deceit":
        return this.playingInfo.smoked;
      case "aegis_of_the_immortal":
        return this.playingInfo.aegis;
      case "aghanims_scepter_2":
        return this.playingInfo.hasScepterAndShard;
      case "aghanims_scepter":
        return this.playingInfo.hasScepter;
      case "aghanims_shard":
        return this.playingInfo.hasShard;
      default:
        return this.itemLabels[itemName];
    }
  }

  /** Creates the watching or coaching activity used by the preview.
   * @param details The localized spectator text.
   * @param imageUrl The spectator artwork URL.
   * @param coaching Whether the activity represents coaching instead of watching.
   * @returns The configured spectator activity.
   */
  private createSpectatorActivity(details: string, imageUrl: string, coaching: boolean): Activity {
    const neutral = this.neutrals[Number(this.previewMatchId) % this.neutrals.length];
    const gameState = this.gameStates[this.form.gameState];
    const inMatch = this.form.gameState === "PRE_GAME" || this.form.gameState === "GAME";
    const state = inMatch
      ? coaching
        ? gameState
        : this.matchInfo?.netWorth
      : gameState;
    const assets = {
      large_image: imageUrl,
      ...(inMatch
        ? {
            small_image: neutral.assetUrl,
            small_text: this.replaceTokens(this.matchInfo?.infoId ?? "Match Id: {{ID}}", {
              "{{ID}}": this.previewMatchId,
            }),
          }
        : {}),
    };

    return {
      name: "Dota 2 RPC",
      type: "Watching",
      details,
      state,
      ...(inMatch
        ? {
            timestamps: this.form.gameState === "PRE_GAME"
              ? { end: this.previewPreGameEnd }
              : { start: this.previewStartedAt },
          }
        : {}),
      assets,
    };
  }

  /** Replaces activity message placeholders with values from the form. @param template The localized activity message. @param values Placeholder values. @returns The formatted activity message. */
  private replaceTokens(template: string, values: Record<string, string | number>): string {
    return Object.entries(values).reduce(
      (message, [token, value]) => message.replaceAll(token, String(value)),
      template,
    );
  }

  /** Loads all localized data used by the current preview.
   * @param locale The language to load.
   * @returns Localized data that can be committed as one update.
   */
  private async loadPreviewLanguage(locale: string): Promise<PreviewLanguageData> {
    const [watching, coaching, playing, match, heroes, customMaps, gameStates] = await Promise.all([
      this.dotaAssetsService.getWatchingInfo(locale),
      this.dotaAssetsService.getCoachInfo(locale),
      this.dotaAssetsService.getPlayingInfo(locale),
      this.dotaAssetsService.getMatchInfo(locale),
      this.dotaAssetsService.listHeroes(locale),
      this.dotaAssetsService.listCustomMaps(locale),
      this.dotaAssetsService.listGameStates(locale),
    ]);

    return { watching, coaching, playing, match, heroes, customMaps, gameStates };
  }

  /** Applies a complete localized data set to the preview.
   * @param data Localized preview data.
   */
  private applyPreviewLanguage(data: PreviewLanguageData): void {
    this.watchingInfo = data.watching;
    this.coachingInfo = data.coaching;
    this.playingInfo = data.playing;
    this.matchInfo = data.match;
    this.heroes = [...data.heroes].sort(
      (first, second) => first.npcName.localeCompare(second.npcName)
        || first.index - second.index,
    );
    this.customMaps = data.customMaps;
    this.gameStates = data.gameStates;

    if (!this.heroes.some((hero) => this.getHeroAssetName(hero) === this.form.heroName)) {
      const firstHero = this.heroes[0];
      if (firstHero) {
        this.form.heroName = this.getHeroAssetName(firstHero);
      }
    }
    if (this.form.mapName !== "normal" && !this.customMaps.some((map) => map.name === this.form.mapName)) {
      this.form.mapName = "normal";
    }
  }

  /** Creates a numeric-looking match ID for spectator examples.
   * @returns A random match ID.
   */
  private createMatchId(): string {
    return String(Math.floor(1000000000 + Math.random() * 8999999999));
  }

  /**
   * Sets the active download tab.
   * @param tab The tab to activate.
   */
  setActiveTab(tab: "windows" | "linux" = "windows"): void {
    switch (tab) {
      case "windows":
      case "linux":
        this.activeTab = tab;
        break;
      default:
        this.activeTab = "windows";
    }
  }

  /**
   * Detects the user's operating system based on user agent data.
   * If platform information is unavailable, it defaults to `windows`.
   * @returns The supported download tab for the detected platform.
   */
  detectOS(): "windows" | "linux" {
    const platform = (navigator as any).userAgentData?.platform;
    return platform?.toLowerCase() === "linux" ? "linux" : "windows";
  }

  /**
   * Updates the background color of content sections based on the scroll position.
   */
  updateIntroClass(): void {
    if (!this.isDesktopScrollLayout()) {
      return;
    }
    const value = window.scrollY / window.innerHeight;
    const nodeList = document.querySelectorAll<HTMLElement>(
      "#wrapper > section > .content",
    );
    for (let i = 0, len = nodeList.length; i < len; i++) {
      nodeList[i].style.backgroundColor = "rgba(255, 255, 255, " + value + ")";
    }
  }

  /**
   * Event listener for the scroll event.
   */
  @HostListener("window:scroll")
  onScrollChange(): void {
    const scrollTop = window.scrollY;
    const scrollDirection = scrollTop - this.lastScrollTop;
    this.lastScrollTop = scrollTop;
    this.updateIntroClass();

    if (
      !this.isDesktopScrollLayout() ||
      this.isSnapping ||
      scrollDirection === 0
    ) {
      return;
    }

    const introTop = this.documentTop(this.introElement.nativeElement);
    const introBottom = this.documentTop(this.nextElement.nativeElement);

    if (scrollTop > introTop && scrollTop < introBottom) {
      this.snapTo(scrollDirection > 0 ? introBottom : introTop);
    }
  }

  /**
   * Event listener for the scrollend event.
   */
  @HostListener("window:scrollend")
  onScrollEnd(): void {
    this.releaseSnap();
  }

  /**
   * Releases the snapping lock and cancels its fallback timer.
   */
  private releaseSnap(): void {
    window.clearTimeout(this.snapTimeout);
    this.isSnapping = false;
  }

  /**
   * Event listener for the wheel event.
   * @param event The wheel event.
   */
  onWheel(event: WheelEvent): void {
    if (!this.isDesktopScrollLayout() || event.deltaY === 0) {
      return;
    }

    const scrollTop = window.scrollY;

    if (this.isSnapping) {
      event.preventDefault();
      return;
    }

    const introTop = this.documentTop(this.introElement.nativeElement);
    const introBottom = introTop + this.introElement.nativeElement.offsetHeight;
    const nextTop = this.documentTop(this.nextElement.nativeElement);
    const nextBottom = nextTop + this.nextElement.nativeElement.offsetHeight;

    if (event.deltaY > 0 && scrollTop < introBottom) {
      event.preventDefault();
      this.snapTo(nextTop);
      return;
    }

    const predictedScrollTop = scrollTop + event.deltaY;

    if (event.deltaY < 0 && scrollTop > introTop && predictedScrollTop <= nextBottom) {
      event.preventDefault();
      this.snapTo(introTop);
    }
  }

  /**
   * Checks whether the desktop layout is active by inspecting the spacer section.
   * @returns `true` when the desktop scroll layout is active.
   */
  private isDesktopScrollLayout(): boolean {
    return this.nextElement.nativeElement.offsetParent !== null;
  }

  /**
   * Animates the document scroll to a target position.
   * @param top The target document scroll position in pixels.
   */
  private snapTo(top: number): void {
    if (Math.abs(window.scrollY - top) <= 1) {
      return;
    }

    this.isSnapping = true;
    window.clearTimeout(this.snapTimeout);
    this.snapTimeout = window.setTimeout(() => this.releaseSnap(), 1200);
    window.scrollTo({ top, behavior: "smooth" });
  }

  /**
   * Gets an element's absolute position in the document.
   * @param element The element whose document position should be measured.
   * @returns The element's top position in document coordinates.
   */
  private documentTop(element: HTMLElement): number {
    return element.getBoundingClientRect().top + window.scrollY;
  }

  /**
   * Scrolls to a page section selected by a navigation control.
   * @param elementId The section identifier: `intro`, `next`, or `install`.
   */
  public scrollToElement(elementId: string): void {
    switch (elementId) {
      case "intro":
        this.snapTo(this.documentTop(this.introElement.nativeElement));
        return;
      case "install":
        this.snapTo(this.documentTop(this.installElement.nativeElement));
        return;
      case "preview":
        this.snapTo(this.documentTop(this.previewElement.nativeElement));
        return;
      case "next":
        this.snapTo(this.documentTop(this.nextElement.nativeElement));
        return;
    }
  }

  /**
   * Executed after the view has been initialized.
   */
  ngAfterViewInit(): void {
    this.setActiveTab(this.detectOS());
    this.lastScrollTop = window.scrollY;
    this.updateIntroClass();

    this.removeWheelListener = this.renderer.listen(
      "window",
      "wheel",
      (event: WheelEvent) => this.onWheel(event),
      { passive: false },
    );

    const wrapper = this.nextElement.nativeElement.parentElement;
    if (wrapper) {
      this.resizeObserver = new ResizeObserver(() => this.keepScrollInBounds());
      this.resizeObserver.observe(wrapper);
    }
  }

  /**
   * Executed on destroy component
   */
  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    window.clearTimeout(this.snapTimeout);
    this.removeWheelListener?.();
  }

  /**
   * Keeps the viewport inside the document after dynamic content changes its height.
   */
  private keepScrollInBounds(): void {
    const scrollTop = window.scrollY;
    if (this.isSnapping) {
      this.releaseSnap();
      window.scrollTo({ top: scrollTop, behavior: "auto" });
    }

    const maxScrollTop = Math.max(
      0,
      (document.scrollingElement ?? document.documentElement).scrollHeight - window.innerHeight,
    );
    const boundedScrollTop = Math.min(Math.max(scrollTop, 0), maxScrollTop);

    if (scrollTop !== boundedScrollTop) {
      this.releaseSnap();
      this.lastScrollTop = boundedScrollTop;
      window.scrollTo({ top: boundedScrollTop, behavior: "auto" });
    }
  }
}
