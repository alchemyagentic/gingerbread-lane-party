// Shared Rankin/Bass Puppet Renderer used on BOTH the Big Screen TV and Mobile Phone Booth

window.PuppetRenderer = (function () {
  function findById(list, id) {
    return (list || []).find((item) => item.id === id) || (list || [])[0];
  }

  function buildPuppetElement(char, catalog, options = {}) {
    const { showName = true, size = 170, interactive = true } = options;
    const outfit = findById(catalog.outfits, char.outfitId);
    const hat = findById(catalog.hats, char.hatId);

    const root = document.createElement('div');
    root.className = 'puppet-root';
    root.style.width = `${size}px`;
    root.style.height = `${Math.round(size * 1.35)}px`;
    if (!interactive) root.style.pointerEvents = 'none';

    const shadow = document.createElement('div');
    shadow.className = 'puppet-shadow';
    root.appendChild(shadow);

    const rig = document.createElement('div');
    rig.className = 'puppet-rig is-idle';
    root.appendChild(rig);

    const useAi = char.displayMode === 'ai' && char.aiFigurineUrl;

    if (useAi) {
      const aiWrap = document.createElement('div');
      aiWrap.className = 'puppet-ai-wrap';
      const img = document.createElement('img');
      img.className = 'puppet-ai-img';
      img.src = char.aiFigurineUrl;
      img.alt = `${char.name} holiday figurine`;
      img.draggable = false;
      aiWrap.appendChild(img);
      rig.appendChild(aiWrap);

      const badge = document.createElement('div');
      badge.className = 'puppet-ai-sparkle';
      badge.textContent = '✨ Magic';
      rig.appendChild(badge);
    } else {
      // 1. Tactile Rankin/Bass costume body PNG
      const bodyWrap = document.createElement('div');
      bodyWrap.className = 'puppet-body-wrap';
      const bodyImg = document.createElement('img');
      bodyImg.className = 'puppet-body-img';
      bodyImg.src = outfit.image;
      bodyImg.alt = outfit.name;
      bodyImg.draggable = false;
      bodyWrap.appendChild(bodyImg);
      rig.appendChild(bodyWrap);

      // 2. Kid's face (photo OR looping live video!) perched cleanly on the collar
      const headSize = Math.round(size * (outfit.headScale || 0.46));
      const headAnchor = document.createElement('div');
      headAnchor.className = 'puppet-head-anchor';
      headAnchor.style.width = `${headSize}px`;
      headAnchor.style.height = `${Math.round(headSize * 1.08)}px`;
      headAnchor.style.left = `${outfit.neckX ?? 50}%`;
      // Position head cleanly overlapping the collar of the 68%-tall body
      const bodyHeightPx = size * 1.35 * 0.68;
      const collarFromBottom = 8 + bodyHeightPx * (1 - (outfit.neckY ?? 8) / 100);
      headAnchor.style.bottom = `${Math.round(collarFromBottom - headSize * 0.14)}px`;

      const headBob = document.createElement('div');
      headBob.className = 'puppet-head-bob';

      const faceFrame = document.createElement('div');
      faceFrame.className = `puppet-face-frame${char.vintageFilter !== false ? ' is-vintage' : ''}`;

      const crop = char.crop || { x: 0, y: 0, zoom: 1 };
      const mediaTransform = `translate(${crop.x || 0}%, ${crop.y || 0}%) scale(${crop.zoom || 1})`;

      if (char.mediaType === 'video' && char.mediaUrl) {
        const video = document.createElement('video');
        video.className = 'puppet-face-media';
        video.src = char.mediaUrl;
        if (char.posterUrl) video.poster = char.posterUrl;
        video.autoplay = true;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('muted', '');
        video.style.transform = mediaTransform;
        // Kick playback cleanly for Safari/Chrome
        video.addEventListener('loadeddata', () => {
          video.play().catch(() => {});
        });
        faceFrame.appendChild(video);

        const vBadge = document.createElement('div');
        vBadge.className = 'puppet-video-badge';
        vBadge.title = 'Live video — click to watch in snowglobe!';
        vBadge.textContent = '▶';
        headBob.appendChild(vBadge);
      } else {
        const faceImg = document.createElement('img');
        faceImg.className = 'puppet-face-media';
        faceImg.src = char.mediaUrl || char.posterUrl;
        faceImg.alt = char.name;
        faceImg.draggable = false;
        faceImg.style.transform = mediaTransform;
        faceFrame.appendChild(faceImg);
      }

      if (hat && hat.redNose) {
        const nose = document.createElement('div');
        nose.className = 'puppet-rudolph-nose';
        faceFrame.appendChild(nose);
      }

      headBob.appendChild(faceFrame);

      // 3. Optional felt Rankin/Bass hat perched on top of head!
      if (hat && hat.image) {
        const hatImg = document.createElement('img');
        hatImg.className = 'puppet-hat-img';
        hatImg.src = hat.image;
        hatImg.alt = hat.name;
        hatImg.draggable = false;
        const hatWidth = Math.round(headSize * (hat.scale || 1.15));
        hatImg.style.width = `${hatWidth}px`;
        hatImg.style.top = `${hat.topOffset ?? -46}%`;
        hatImg.style.left = `${50 + (hat.leftOffset || 0)}%`;
        headBob.appendChild(hatImg);
      }

      headAnchor.appendChild(headBob);
      rig.appendChild(headAnchor);
    }

    if (showName && char.name) {
      const plate = document.createElement('div');
      plate.className = 'puppet-nameplate';
      plate.textContent = char.name;
      root.appendChild(plate);
    }

    return root;
  }

  return { buildPuppetElement, findById };
})();
