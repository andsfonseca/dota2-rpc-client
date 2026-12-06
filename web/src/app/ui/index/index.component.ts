import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  ViewChild,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { CodeWithClipboardComponent } from "src/app/components/code-with-clipboard/code-with-clipboard.component";

@Component({
  selector: "app-root",
  templateUrl: "./index.component.html",
  styleUrls: ["./index.component.scss"],
  host: {
    id: "wrapper",
  },
  standalone: true,
  imports: [CommonModule, CodeWithClipboardComponent],
})
export class IndexComponent implements AfterViewInit {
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
   * The last scroll position.
   */
  private lastScrollTop: number = 0;
  /**
   * A flag indicating whether a scroll snap animation is running.
   */
  private isSnapping = false;
  /**
   * The currently active download tab.
   */
  activeTab: "windows" | "linux" = "windows";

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
    this.isSnapping = false;
  }

  /**
   * Event listener for the wheel event.
   * @param event The wheel event.
   */
  @HostListener("window:wheel", ["$event"])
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
  }
}
