import { Game } from './core/game.js';

const boot = document.getElementById('boot');

function showFatal(err) {
  console.error(err);
  if (!boot) return;
  boot.innerHTML = '';
  const mark = document.createElement('div');
  mark.className = 'boot-mark';
  mark.textContent = '!';
  mark.style.background = '#ff7a6b';
  const title = document.createElement('p');
  title.className = 'boot-title';
  title.textContent = 'NÃO FOI POSSÍVEL INICIAR';
  const sub = document.createElement('p');
  sub.className = 'boot-sub';
  sub.style.maxWidth = '520px';
  sub.style.textAlign = 'center';
  sub.textContent = `O navegador não conseguiu criar o mundo 3D. Verifique se o WebGL está ativo e recarregue a página. (${err?.message || err})`;
  boot.appendChild(mark);
  boot.appendChild(title);
  boot.appendChild(sub);
}

async function bootGame() {
  try {
    if (!window.WebGL2RenderingContext && !document.createElement('canvas').getContext('webgl')) {
      throw new Error('WebGL indisponível');
    }
    const game = new Game(document.getElementById('game'));
    window.wordbrasil = game; // útil para depurar no console
    await game.init();
  } catch (err) {
    showFatal(err);
  }
}

bootGame();
