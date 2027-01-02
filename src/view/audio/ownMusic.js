// Plays the rider's own files on the radio. A film works too, only its sound is heard
export class OwnMusic {
  /** ended: called when a song is over. failed: called when the browser cannot play the file. */
  constructor(ctx, output, { ended, failed }) {
    this.player = document.createElement('video'); // plays sound files as well, and it is never put on the page
    this.player.playsInline = true;
    this.player.preload = 'auto';
    this.player.onended = ended;
    this.player.onerror = () => this.address && failed();
    this.player.ontimeupdate = () => this.isSilent() && failed();
    ctx.createMediaElementSource(this.player).connect(output);
  }

  /** A film without a sound track plays, but there is nothing to hear. */
  isSilent() {
    const { player } = this;
    if (!this.address || player.currentTime < 2) return false;
    if (player.audioTracks) return player.audioTracks.length === 0;
    return player.mozHasAudio === false || player.webkitAudioDecodedByteCount === 0;
  }

  /** file: what to play, or null for silence. */
  load(file) {
    const old = this.address;
    this.starting = null; // a start of the file before no longer counts
    this.address = file ? URL.createObjectURL(file) : null;
    if (this.address) this.player.src = this.address;
    else this.player.removeAttribute('src');
    if (!this.address) this.player.load();
    if (old) URL.revokeObjectURL(old);
  }

  /** Called often: starts or stops the song only when that changes something. */
  setPlaying(wanted) {
    const { player } = this;
    if (!this.address || wanted === !player.paused) return;
    if (!wanted) return player.pause();
    if (this.starting) return;
    const start = (this.starting = player.play());
    start
      .catch(() => null) // not allowed before the first click, tried again later
      .finally(() => this.starting === start && (this.starting = null));
  }
}
