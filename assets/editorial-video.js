(() => {
  const player = document.getElementById('editorialVideo');
  const section = document.getElementById('video');
  const button = player?.querySelector('[data-play-video]');
  const source = section?.querySelector('[data-video-link]');
  if (!player || !button || !source) return;

  const id = new URL(source.href).pathname.slice(1);
  if (!/^[\w-]{11}$/.test(id)) return;
  const poster = [...player.children];
  button.hidden = false;
  button.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`;
    frame.title = document.getElementById('video-heading').textContent;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    player.replaceChildren(frame);
    frame.focus();
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting || document.fullscreenElement) return;
        observer.disconnect();
        player.replaceChildren(...poster);
      });
      observer.observe(player);
    }
  });
})();
