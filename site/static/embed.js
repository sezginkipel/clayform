/**
 * Clayform <clayform-viewer> Drop-In 3D Web Component (v0.22.0)
 *
 * Embed any Clayform template or .glb on any webpage, blog, Notion embed, or docs site:
 *   <script type="module" src="https://clayform.sadelabs.site/embed.js"></script>
 *   <clayform-viewer template="knight" height="380"></clayform-viewer>
 *
 * Attributes:
 *   - template: built-in Clayform template ID (e.g. "knight", "dragon", "chest", "robot")
 *   - glb: external .glb URL (optional alternative to template)
 *   - height: CSS height in px or units (default "360px")
 *   - badge: "false" to hide the attribution link
 */
class ClayformViewerElement extends HTMLElement {
	connectedCallback() {
		if (this.shadowRoot) return;
		const root = this.attachShadow({ mode: 'open' });
		const tpl = (this.getAttribute('template') || 'knight').trim();
		const glb = (this.getAttribute('glb') || '').trim();
		const rawH = (this.getAttribute('height') || '360').trim();
		const height = /^\d+$/.test(rawH) ? `${rawH}px` : rawH;
		const showBadge = this.getAttribute('badge') !== 'false';

		const wrap = document.createElement('div');
		wrap.style.cssText = `position:relative;width:100%;height:${height};border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;background:#f8fafc;font-family:system-ui,-apple-system,sans-serif;`;

		if (!glb) {
			const iframe = document.createElement('iframe');
			iframe.src = `https://clayform.sadelabs.site/play?template=${encodeURIComponent(tpl)}&embed=1`;
			iframe.title = `Clayform 3D Model: ${tpl}`;
			iframe.loading = 'lazy';
			iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;';
			wrap.appendChild(iframe);
		} else {
			const msg = document.createElement('a');
			msg.href = `https://clayform.sadelabs.site/play`;
			msg.target = '_blank';
			msg.rel = 'noopener noreferrer';
			msg.textContent = 'Open interactive 3D model in Clayform Studio';
			msg.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;color:#1c3f94;font-weight:600;text-decoration:none;';
			wrap.appendChild(msg);
		}

		if (showBadge) {
			const pill = document.createElement('a');
			pill.href = `https://clayform.sadelabs.site/templates/${encodeURIComponent(tpl)}`;
			pill.target = '_blank';
			pill.rel = 'noopener noreferrer';
			pill.textContent = '3D by Clayform MCP';
			pill.style.cssText =
				'position:absolute;right:10px;bottom:10px;padding:4px 9px;border-radius:999px;background:rgba(255,255,255,0.94);border:1px solid #e5e7eb;color:#111827;font-size:11px;font-weight:600;text-decoration:none;box-shadow:0 1px 4px rgba(0,0,0,0.06);';
			wrap.appendChild(pill);
		}

		root.appendChild(wrap);
	}
}

if (typeof window !== 'undefined' && !customElements.get('clayform-viewer')) {
	customElements.define('clayform-viewer', ClayformViewerElement);
}
