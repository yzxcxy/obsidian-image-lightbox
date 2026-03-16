const { Modal, Plugin } = require("obsidian");

class ImageLightboxModal extends Modal {
  constructor(app, imageEl) {
    super(app);
    this.sourceImageEl = imageEl;
    this.zoom = 1;
    this.minZoom = 0.5;
    this.maxZoom = 8;
    this.zoomFactor = 1.2;
    this.naturalWidth = imageEl.naturalWidth || 0;
    this.naturalHeight = imageEl.naturalHeight || 0;
    this.viewportEl = null;
    this.stageEl = null;
    this.previewImageEl = null;
    this.zoomBadgeEl = null;
    this.fitButtonEl = null;
    this.resizeObserver = null;
    this.onWheelBound = null;
    this.onFitBound = null;
    this.onDoubleClickBound = null;
    this.onMouseDownBound = null;
    this.onMouseMoveBound = null;
    this.onMouseUpBound = null;
    this.onImageLoadBound = null;
    this.onImageErrorBound = null;
    this.isPointerDown = false;
    this.isDragging = false;
    this.dragThreshold = 4;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragScrollLeft = 0;
    this.dragScrollTop = 0;
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass("image-lightbox-modal");
    contentEl.empty();

    const headerEl = contentEl.createDiv({ cls: "image-lightbox-header" });
    const titleWrapEl = headerEl.createDiv({ cls: "image-lightbox-title-wrap" });
    titleWrapEl.createDiv({ cls: "image-lightbox-title", text: this.getTitle() });
    titleWrapEl.createDiv({
      cls: "image-lightbox-hint",
      text: "滚轮缩放，左键拖动，双击适配，Esc 关闭"
    });

    const controlsEl = headerEl.createDiv({ cls: "image-lightbox-controls" });
    this.zoomBadgeEl = controlsEl.createDiv({ cls: "image-lightbox-zoom", text: "100%" });
    this.fitButtonEl = controlsEl.createEl("button", {
      cls: "image-lightbox-fit-button",
      text: "适配"
    });

    this.viewportEl = contentEl.createDiv({ cls: "image-lightbox-viewport" });
    this.stageEl = this.viewportEl.createDiv({ cls: "image-lightbox-stage" });
    this.previewImageEl = this.stageEl.createEl("img", {
      cls: "image-lightbox-image",
      attr: {
        alt: this.sourceImageEl.alt || "Image preview"
      }
    });
    this.previewImageEl.draggable = false;

    this.onWheelBound = this.handleWheel.bind(this);
    this.onFitBound = this.handleFit.bind(this);
    this.onDoubleClickBound = this.handleDoubleClick.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onImageLoadBound = this.handleImageLoad.bind(this);
    this.onImageErrorBound = this.handleImageError.bind(this);

    this.viewportEl.addEventListener("wheel", this.onWheelBound, { passive: false });
    this.stageEl.addEventListener("wheel", this.onWheelBound, { passive: false });
    this.previewImageEl.addEventListener("wheel", this.onWheelBound, { passive: false });
    this.fitButtonEl.addEventListener("click", this.onFitBound);
    this.viewportEl.addEventListener("dblclick", this.onDoubleClickBound);
    this.previewImageEl.addEventListener("dblclick", this.onDoubleClickBound);
    this.viewportEl.addEventListener("mousedown", this.onMouseDownBound);
    this.previewImageEl.addEventListener("mousedown", this.onMouseDownBound);
    document.addEventListener("mousemove", this.onMouseMoveBound);
    document.addEventListener("mouseup", this.onMouseUpBound);
    this.previewImageEl.addEventListener("load", this.onImageLoadBound);
    this.previewImageEl.addEventListener("error", this.onImageErrorBound);

    this.resizeObserver = new ResizeObserver(() => this.render());
    this.resizeObserver.observe(this.viewportEl);

    const source = this.getSource();
    if (!source) {
      this.handleImageError();
      return;
    }

    this.previewImageEl.src = source;
    if (this.previewImageEl.complete && this.previewImageEl.naturalWidth > 0) {
      this.handleImageLoad();
    }
  }

  onClose() {
    if (this.viewportEl && this.onWheelBound) {
      this.viewportEl.removeEventListener("wheel", this.onWheelBound);
      this.viewportEl.removeEventListener("dblclick", this.onDoubleClickBound);
      this.viewportEl.removeEventListener("mousedown", this.onMouseDownBound);
      this.viewportEl.classList.remove("is-dragging");
    }
    if (this.stageEl && this.onWheelBound) {
      this.stageEl.removeEventListener("wheel", this.onWheelBound);
    }
    if (this.previewImageEl && this.onWheelBound) {
      this.previewImageEl.removeEventListener("wheel", this.onWheelBound);
      this.previewImageEl.removeEventListener("dblclick", this.onDoubleClickBound);
      this.previewImageEl.removeEventListener("mousedown", this.onMouseDownBound);
      this.previewImageEl.removeEventListener("load", this.onImageLoadBound);
      this.previewImageEl.removeEventListener("error", this.onImageErrorBound);
    }
    if (this.fitButtonEl && this.onFitBound) {
      this.fitButtonEl.removeEventListener("click", this.onFitBound);
    }
    if (this.onMouseMoveBound) {
      document.removeEventListener("mousemove", this.onMouseMoveBound);
    }
    if (this.onMouseUpBound) {
      document.removeEventListener("mouseup", this.onMouseUpBound);
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }

    this.contentEl.empty();
    this.modalEl.removeClass("image-lightbox-modal");
  }

  getSource() {
    return this.sourceImageEl.currentSrc || this.sourceImageEl.getAttribute("src") || "";
  }

  getTitle() {
    const alt = (this.sourceImageEl.alt || "").trim();
    if (alt) {
      return alt;
    }

    const source = this.getSource();
    if (!source) {
      return "图片查看器";
    }

    try {
      const url = new URL(source, window.location.href);
      const lastSegment = url.pathname.split("/").pop() || "";
      return decodeURIComponent(lastSegment) || "图片查看器";
    } catch (error) {
      const lastSegment = source.split("/").pop() || "";
      return lastSegment || "图片查看器";
    }
  }

  handleImageLoad() {
    if (!this.previewImageEl) return;

    this.naturalWidth = this.previewImageEl.naturalWidth || this.naturalWidth || 1;
    this.naturalHeight = this.previewImageEl.naturalHeight || this.naturalHeight || 1;
    window.requestAnimationFrame(() => this.render());
  }

  handleImageError() {
    if (!this.stageEl) return;

    this.stageEl.empty();
    this.stageEl.createDiv({
      cls: "image-lightbox-empty",
      text: "图片加载失败，无法打开预览。"
    });
  }

  getFitScale() {
    if (!this.viewportEl || !this.naturalWidth || !this.naturalHeight) {
      return 1;
    }

    const padding = 24;
    const availableWidth = Math.max(this.viewportEl.clientWidth - padding, 1);
    const availableHeight = Math.max(this.viewportEl.clientHeight - padding, 1);
    return Math.min(availableWidth / this.naturalWidth, availableHeight / this.naturalHeight);
  }

  render() {
    if (!this.viewportEl || !this.stageEl || !this.previewImageEl) return;
    if (!this.naturalWidth || !this.naturalHeight) return;

    const fitScale = this.getFitScale();
    const scale = fitScale * this.zoom;
    const width = Math.max(this.naturalWidth * scale, 1);
    const height = Math.max(this.naturalHeight * scale, 1);

    this.previewImageEl.style.width = `${width}px`;
    this.previewImageEl.style.height = `${height}px`;
    this.stageEl.style.width = `${Math.max(width, this.viewportEl.clientWidth)}px`;
    this.stageEl.style.height = `${Math.max(height, this.viewportEl.clientHeight)}px`;

    if (this.zoomBadgeEl) {
      this.zoomBadgeEl.textContent = `${Math.round(this.zoom * 100)}%`;
    }
  }

  handleWheel(event) {
    if (!this.viewportEl || !this.previewImageEl || !this.naturalWidth || !this.naturalHeight) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const previousZoom = this.zoom;
    const nextZoom = event.deltaY < 0
      ? Math.min(this.maxZoom, previousZoom * this.zoomFactor)
      : Math.max(this.minZoom, previousZoom / this.zoomFactor);

    if (Math.abs(nextZoom - previousZoom) < 0.0001) return;

    const viewportRect = this.viewportEl.getBoundingClientRect();
    const previousWidth = this.previewImageEl.getBoundingClientRect().width || 1;
    const previousHeight = this.previewImageEl.getBoundingClientRect().height || 1;
    const pointerX = event.clientX - viewportRect.left + this.viewportEl.scrollLeft;
    const pointerY = event.clientY - viewportRect.top + this.viewportEl.scrollTop;
    const anchorX = pointerX / previousWidth;
    const anchorY = pointerY / previousHeight;

    this.zoom = nextZoom;
    this.render();

    const nextWidth = this.previewImageEl.getBoundingClientRect().width || 1;
    const nextHeight = this.previewImageEl.getBoundingClientRect().height || 1;
    this.viewportEl.scrollLeft = anchorX * nextWidth - (event.clientX - viewportRect.left);
    this.viewportEl.scrollTop = anchorY * nextHeight - (event.clientY - viewportRect.top);
  }

  handleFit(event) {
    if (!this.viewportEl) return;
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }

    this.zoom = 1;
    this.render();
    this.viewportEl.scrollLeft = 0;
    this.viewportEl.scrollTop = 0;
  }

  handleDoubleClick(event) {
    this.handleFit(event);
  }

  canPan() {
    if (!this.viewportEl || !this.previewImageEl) return false;

    const imageRect = this.previewImageEl.getBoundingClientRect();
    return imageRect.width > this.viewportEl.clientWidth + 1
      || imageRect.height > this.viewportEl.clientHeight + 1;
  }

  handleMouseDown(event) {
    if (!this.viewportEl || event.button !== 0 || !this.canPan()) return;

    this.isPointerDown = true;
    this.isDragging = false;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragScrollLeft = this.viewportEl.scrollLeft;
    this.dragScrollTop = this.viewportEl.scrollTop;
    event.preventDefault();
  }

  handleMouseMove(event) {
    if (!this.viewportEl || !this.isPointerDown || !this.canPan()) return;

    const deltaX = event.clientX - this.dragStartX;
    const deltaY = event.clientY - this.dragStartY;

    if (!this.isDragging) {
      if (Math.abs(deltaX) < this.dragThreshold && Math.abs(deltaY) < this.dragThreshold) {
        return;
      }
      this.isDragging = true;
      this.viewportEl.classList.add("is-dragging");
    }

    this.viewportEl.scrollLeft = this.dragScrollLeft - deltaX;
    this.viewportEl.scrollTop = this.dragScrollTop - deltaY;
    event.preventDefault();
  }

  handleMouseUp() {
    if (!this.viewportEl) return;

    this.isPointerDown = false;
    this.isDragging = false;
    this.viewportEl.classList.remove("is-dragging");
  }
}

class ImageLightboxPlugin extends Plugin {
  async onload() {
    this.registerDomEvent(document, "click", (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target;
      if (!(target instanceof Element)) return;

      const imageEl = this.findImageElement(target);
      if (!imageEl) return;

      event.preventDefault();
      event.stopPropagation();
      new ImageLightboxModal(this.app, imageEl).open();
    }, true);
  }

  findImageElement(target) {
    if (target.closest(".image-lightbox-modal")) {
      return null;
    }

    const imageEl = target.closest("img");
    if (!(imageEl instanceof HTMLImageElement)) {
      return null;
    }

    if (!this.isSupportedImage(imageEl)) {
      return null;
    }

    return imageEl;
  }

  isSupportedImage(imageEl) {
    if (!imageEl.getAttribute("src") && !imageEl.currentSrc) {
      return false;
    }

    if (imageEl.closest(".modal, .menu, .popover, .suggestion-container, .workspace-ribbon")) {
      return false;
    }

    return Boolean(
      imageEl.closest(".markdown-rendered, .markdown-preview-view, .markdown-reading-view, .markdown-source-view.mod-cm6, .cm-content, .image-embed")
    );
  }
}

module.exports = ImageLightboxPlugin;
module.exports.default = ImageLightboxPlugin;
