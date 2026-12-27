import { $, dom, toast } from '../core/dom.js';
import { currentSong, mobilePlayer, state } from '../core/state.js';
import { extractYouTubeId } from '../data/format.js';
import { updateBottomPadding } from './position.js';
import { dismissPlayerTip } from '../ui/navigation.js';

// VIDEO PANEL TOGGLE
function setVideoSize(large){
  document.body.classList.toggle('video-large',large);
  $('video-size').setAttribute('aria-pressed',String(large));
  $('video-size').setAttribute('aria-label',large?'Show chart alongside video':'Enlarge video');
}
function presentVideo(){
  const visible=state.videoVisible;
  const focus=visible && mobilePlayer.matches;
  document.body.classList.toggle('video-focus',focus);
  setVideoSize(false);
  dom.videoPanel.classList.toggle('hidden',!visible);
  dom.btnVideo.classList.toggle('active',visible);
  dom.btnVideo.setAttribute('aria-pressed',String(visible));
  $('view-video').textContent=visible?'Close reference video':'Open reference video';
  dom.btnVideo.querySelector('span').textContent=focus?'Close':'Video';
  dom.btnVideo.setAttribute('aria-label',visible?'Close video':'Open video');
  if (visible && document.body.classList.contains('performing')) $('stage-toggle').click();
  requestAnimationFrame(updateBottomPadding);
}
function updateVideo(song) {
  const id=state.videoVisible && extractYouTubeId(song?.youtube_id);
  state.videoVisible=!!id;
  if(id) {
    const url='https://www.youtube.com/embed/'+id;
    if(dom.uiVideo.getAttribute('src')!==url) dom.uiVideo.src=url;
  } else dom.uiVideo.removeAttribute('src');
  presentVideo();
}
function toggleVideo() {
  dismissPlayerTip();
  if(!state.videoVisible && !extractYouTubeId(currentSong()?.youtube_id)){
    toast(currentSong()?'No video yet. Add a YouTube link in Edit song.':'Select a song first.');
    return;
  }
  state.videoVisible=!state.videoVisible;
  updateVideo(currentSong());
}
$('video-size').onclick=()=>setVideoSize(!document.body.classList.contains('video-large'));
dom.btnVideo.addEventListener('click',toggleVideo);

export { presentVideo, toggleVideo, updateVideo };
