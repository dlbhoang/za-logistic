// ui/rendererSync.js - Enhanced Renderer with sync support
import { Renderer } from './renderer.js';

export class RendererSync extends Renderer {
  constructor(rootEl, model, selection, bus, syncManager) {
    super(rootEl, model, selection, bus);
    this.syncManager = syncManager;
    this.syncIndicator = null;
    
    this._setupSyncUI();
    this._setupSyncListeners();
  }

  _setupSyncUI() {
    this.syncIndicator = document.createElement('div');
    this.syncIndicator.className = 'sync-indicator';
    this.syncIndicator.innerHTML = `
      <div class="sync-status">
        <span class="sync-dot"></span>
        <span class="sync-text">Khởi tạo...</span>
      </div>
    `;
    
    Object.assign(this.syncIndicator.style, {
      position: 'fixed',
      bottom: '10px',
      right: '10px',
      padding: '8px 12px',
      backgroundColor: '#f0f0f0',
      border: '1px solid #ccc',
      borderRadius: '4px',
      fontSize: '12px',
      zIndex: '1000'
    });

    if (this.root) {
      this.root.parentElement?.append(this.syncIndicator);
    }
  }

  _setupSyncListeners() {
    if (!this.bus) return;
    this.bus.on('sync:connected', () => this._updateSyncIndicator('connected'));
    this.bus.on('sync:disconnected', () => this._updateSyncIndicator('disconnected'));
    this.bus.on('sync:success', () => {
      this._updateSyncIndicator('success');
      setTimeout(() => this._updateSyncIndicator('connected'), 2000);
    });
  }

  _updateSyncIndicator(status) {
    if (!this.syncIndicator) return;
    const dot = this.syncIndicator.querySelector('.sync-dot');
    const text = this.syncIndicator.querySelector('.sync-text');
    const colors = {
      connected: '#4CAF50',
      disconnected: '#FF9800',
      success: '#2196F3'
    };
    const labels = {
      connected: 'Đã kết nối',
      disconnected: 'Mất kết nối',
      success: 'Đã lưu'
    };
    if (dot) dot.style.backgroundColor = colors[status] || '#999';
    if (text) text.textContent = labels[status] || 'Khởi tạo...';
  }

  render() {
    super.render();
  }

  destroy() {
    this.syncIndicator?.remove();
    super.destroy?.();
  }
}

export default RendererSync;
