import { Component, Input, OnDestroy, OnInit } from "@angular/core";

/**
 * Primitive timestamp values used by a Discord activity.
 */
export interface ActivityTimestamps {
  /** Unix timestamp used to calculate the live clock. */
  start?: number;
  /** Unix timestamp used to calculate the countdown. */
  end?: number;
}

/**
 * Artwork and hover text used by a Discord activity.
 */
export interface ActivityAssets {
  /** Image URL used for the main artwork. */
  large_image?: string;
  /** Text displayed when the main artwork is hovered. */
  large_text?: string;
  /** Image URL used for the secondary artwork. */
  small_image?: string;
  /** Text displayed when the secondary artwork is hovered. */
  small_text?: string;
}

/**
 * Primitive Rich Presence data rendered by the preview.
 */
export interface Activity {
  /** Application name displayed in the activity header. */
  name: string;
  /** Activity type name or legacy numeric Discord activity type. */
  type: string | number;
  /** Primary activity description. */
  details?: string;
  /** Secondary activity description. */
  state?: string;
  /** Optional activity clock timestamps. */
  timestamps?: ActivityTimestamps;
  /** Optional activity artwork. */
  assets?: ActivityAssets;
}

@Component({
  selector: "rich-presence-preview",
  templateUrl: "./rich-presence-preview.component.html",
  styleUrls: ["./rich-presence-preview.component.scss"],
  standalone: true,
})
export class RichPresencePreviewComponent implements OnInit, OnDestroy {
  /**
   * Rich Presence data displayed in the preview card.
   */
  @Input({ required: true }) activity!: Activity;

  /**
   * Current Unix timestamp.
   */
  private currentTime = Math.floor(Date.now() / 1000);

  /**
   * Timer that refreshes the displayed activity timestamp.
   */
  private timestampTimer?: number;

  /**
   * Discord activity type labels.
   */
  private readonly activityTypeNames: Record<number, string> = {
    0: "Playing",
    1: "Streaming",
    2: "Listening to",
    3: "Watching",
    5: "Competing in",
  };

  /**
   * Executed on Initialize Component.
   */
  ngOnInit(): void {
    this.timestampTimer = window.setInterval(() => {
      this.currentTime = Math.floor(Date.now() / 1000);
    }, 1000);
  }

  /**
   * Executed on Destroy Component.
   */
  ngOnDestroy(): void {
    if (this.timestampTimer !== undefined) {
      window.clearInterval(this.timestampTimer);
    }
  }

  /**
   * Gets the readable activity type shown in the card header.
   * @returns The activity type.
   */
  get activityType(): string {
    if (typeof this.activity.type === "number") {
      return this.activityTypeNames[this.activity.type] ?? "Playing";
    }

    return this.activity.type;
  }

  /**
   * Gets the activity header.
   * @returns The activity header.
   */
  get activityHeading(): string {
    return this.activityType;
  }

  /**
   * Gets the hover text for the main artwork.
   * @returns The main artwork text.
   */
  get largeImageText(): string | undefined {
    return this.activity.assets?.large_text;
  }

  /**
   * Gets the hover text for the secondary artwork.
   * @returns The secondary artwork text.
   */
  get smallImageText(): string | undefined {
    return this.activity.assets?.small_text;
  }

  /**
   * Identifies a countdown timestamp.
   * @returns Whether the activity timestamp counts down to an end time.
   */
  get isCountdown(): boolean {
    return this.activity.timestamps?.end !== undefined;
  }

  /**
   * Formats the activity timestamp as a Discord-style clock.
   * @returns The formatted clock value, or an empty string when unavailable.
   */
  get timestampLabel(): string {
    const timestamps = this.activity.timestamps;

    if (!timestamps) {
      return "";
    }

    if (timestamps.end !== undefined) {
      return this.formatDuration(Math.max(0, timestamps.end - this.currentTime));
    }

    if (timestamps.start !== undefined) {
      return this.formatDuration(Math.max(0, this.currentTime - timestamps.start));
    }

    return "";
  }

  /**
   * Formats a duration in seconds using Discord-style minutes and seconds.
   * @param seconds The duration to format.
   * @returns A duration formatted as `m:ss` or `h:mm:ss`.
   */
  private formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    const paddedSeconds = remainingSeconds.toString().padStart(2, "0");

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, "0")}:${paddedSeconds}`;
    }

    return `${minutes}:${paddedSeconds}`;
  }
}
