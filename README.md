# WORDBRASIL

Simulador de vida em mundo aberto inspirado no Brasil. Este repositório contém a **demo jogável (v0.16 · Bondinho)**, feita para rodar direto no navegador com WebGL, com **gráficos realistas**, **criador de personagem**, **necessidades completas**, **economia com banco e contas**, **inventário**, **apartamento mobiliado**, uma **delegacia visitável**, **katana que só pesca peixes**, **ônibus da cidade**, **bondinho para a praia, o Pão de Açúcar e a mansão** e um **carro pessoal dirigível**. As casas dos moradores ficam fechadas: **só o seu apartamento e a Mansão Aurora (depois de comprada) são acessíveis**.

> **Jogue agora:** https://santosisabelle22-wq.github.io/wordbrasil/

---

## Bondinho: praia, Pão de Açúcar e mansão (v0.16)

- **Estações funcionais:** embarque no bondinho na **Praia do Sol**, no **topo do Pão de Açúcar** e no portão da **Mansão Aurora**. Aperte `E` na estação para abrir o painel de destinos.
- **Viagem real:** passagem de **R$ 6,00** por trecho, desconto da carteira, tempo passando, tela de transição e desembarque no destino — igual ao ônibus, mas com vista aérea.
- **No topo do Pão de Açúcar:** plataforma caminhável no cume do morro, com corrimãos, bandeira e estação do bondinho. O personagem chega lá de bondinho e pode voltar pelas estações.
- **Pão de Açúcar no horizonte:** morro arredondado, Morro da Urca, cabos e cabine decorativa aparecem na orla.
- **Mapa e HUD:** Ícones das estações no minimapa, modal com saldo e atalhos `1`–`3` (ou clique) para viajar.

## Natação no mar (v0.14)

- **Nadar na Praia do Sol:** entre no mar (lado leste da praia) e o personagem passa a nadar automaticamente, com animação de braçada e flutuação na água.
- **Controles:** use `WASD` para nadar (Shift para nadar mais rápido) e volte para a areia para sair da água.
- **Limites naturais:** o nado é limitado à faixa segura do mar; bicicleta e carro continuam na terra.
- **Água mais realista:** o mar ficou levemente transparente para dar profundidade.

## Sangue ao abater peixes (v0.13)

- **Sangue na água:** ao golpear peixes com a katana (`F`), um jato de gotas vermelhas espirra para cima e cai de volta no mar, enquanto manchas de sangue se espalham e se dissolvem na superfície.
- **Lâmina manchada:** a katana fica temporariamente avermelhada depois de acertar e vai "secando" em poucos segundos.
- **Só peixes:** NPCs e pessoas continuam intocados — a regra de que a katana serve apenas para pescar permanece.
- **Leve:** efeitos simples (gotas em partículas + manchas que crescem e desaparecem) que se limpam sozinhos, sem custo perceptível de FPS.

## Texturas realistas (v0.12)

- **Mapas de normal de verdade:** cada superfície agora tem relevo próprio, gerado a partir do desenho da textura (não é mais o mesmo "bump" genérico em tudo). O asfalto mostra o agregado, a calçada mostra as juntas e o bisel das placas, a madeira mostra os veios, os azulejos mostram o rejunte e a grama mostra as folhas.
- **Resolução maior e tiling denso:** chão, ruas, calçadas, areia, concreto, madeira e azulejo passaram para **512×512** com repetição mais fina, então a textura não "estoura" nem borra de perto.
- **Padrões naturais:** grão fino, manchas de umidade/desgaste, rachaduras, pedrinhas de quartzo no asfalto, ondulações de vento na areia, nós e veios na madeira e esmalte nos azulejos — em vez do chuvisco uniforme de antes.
- **Anisotropia 16 + mipmaps:** o piso fica nítido em ângulo rasgado (olhando a rua à frente) sem serrilhado.
- **Custo controlado:** os mapas são gerados uma única vez durante a tela "preparando a cidade…" e reaproveitados; interiores e fachadas já em cache. Sem queda perceptível de FPS.

## Fundamentos: personagem, necessidades, banco e inventário (v0.11)

- **Criador de personagem:** ao apertar **JOGAR**, monte seu visual com preview 3D ao vivo — nome, tom de pele, cor e estilo de cabelo, olhos, camisa, calça, sapatos e acessório (óculos, boné, brinco, colar).
- **Personalidade:** escolha até **2 características** entre 6 (Extrovertido, Tímido, Organizado, Criativo, Atlético e Caseiro). Elas mudam conversas, salário, energia, velocidade, aluguel e contas de verdade.
- **7 necessidades:** fome, sede, sono, higiene, **diversão**, **socialização** e **energia**, com barras, avisos e consequências reais (fome/sede/sono zerados drenam energia; energia baixa reduz velocidade).
- **Economia integrada:** carteira, **conta bancária** e **dívida**. Use o celular (`Tab`) para depositar, sacar, ver o extrato e pagar contas.
- **Aluguel e contas:** o apartamento tem aluguel semanal e contas da casa; a cobrança automática usa banco → carteira → dívida. Dá para pagar adiantado no celular.
- **Inventário:** compras do mercado, da loja e itens achados vão para a mochila. **Use** comida/bebida, **equipe** roupas e acessórios e **coloque** decoração em casa.
- **Carreira:** turnos de trabalho dão salário, XP e níveis; o perfil no celular mostra carreira, nível e próximo nível.
- **Save v2:** personagem, banco, inventário, necessidades, finanças, profissão, relações, decoração, mansão, posição e NPCs. Saves antigos (v1) são **migrados automaticamente**.

Veja o diagnóstico completo e o plano em [docs/ROADMAP.md](docs/ROADMAP.md).

## Mansão Aurora (v0.10)

- **Onde fica:** no quarteirão vizinho ao do apartamento, bem no meio da cidade. Dá para chegar a pé ou descer no ponto de ônibus da Praça Central.
- **Quanto custa:** **R$ 500**. Aproxime-se do portão e aperte `E` para comprar. Se faltar dinheiro, o jogo avisa quanto falta e não desconta nada.
- **Depois da compra:** o portão se abre, o letreiro muda para **VENDIDA · SUA CASA** e a mansão passa a ser sua casa. A compra fica salva no navegador.
- **Interior completo:** sala com sofá e TV, mesa de jantar, cozinha com geladeira e pia, suíte com cama, banheiro com chuveiro, quadros, plantas e iluminação própria.
- **Área externa:** jardim na frente com fonte e palmeiras, e piscina com deck atrás da casa.
- **Interações:** dormir, comer/beber na geladeira, beber água na pia, tomar banho e assistir TV funcionam igual ao apartamento.
- **Cidade preservada:** as casas dos outros moradores continuam fechadas; a mansão é a única nova residência acessível.

## Só a minha casa (v0.9)

- **Casas dos moradores fechadas:** as portas das outras residências não abrem mais; chegar perto delas não mostra a opção de entrar.
- **Seu apartamento:** o Edifício Aurora continua acessível, com cama, geladeira, pia, chuveiro, sofá e TV. Junto com a mansão comprada, é o único interior residencial que você pode usar.
- **Roubo desativado:** sem acesso às casas, o nível de procurado e a cadeia ficam sem gatilho de roubo nesta versão. A delegacia continua visitável.
- **Sem perder o carro e o ônibus:** todas as outras funções (carro, bicicleta, ônibus, trabalho, compras, pesca e delegacia) seguem funcionando.

---

## Por que não Unreal Engine 5?

O ambiente de desenvolvimento usado para construir esta versão não tem Unreal Engine 5, Unity ou Godot instalados, nem GPU/editor para compilar e testar um projeto 3D nativo. O GitHub Pages também só publica arquivos estáticos.

Para entregar algo **funcional e jogável de verdade**, sem depender de instalação pesada, a base foi feita em **Three.js (WebGL)** com módulos ES e **sem etapa de build**. A arquitetura é separada por sistemas, então o projeto pode crescer e, se você instalar a UE5 depois, servir de referência de regras de jogo, economia, necessidades e nível de cidade.

---

## Casas visitáveis e bens (v0.3 — desativado na v0.9)

- **Entrar nas casas:** aproxime-se da porta de qualquer casa residencial e aperte `E`. O jogo carrega uma sala mobiliada de verdade (cama, sofá, TV, cozinha, geladeira, tapete, planta e quadro).
- **Sair:** aperte `E` na porta de saída para voltar para a rua, exatamente de onde entrou.
- **Pegar bens:** dentro da casa há dinheiro, lanche e água para coletar com `E`. O dinheiro entra no seu saldo e o lanche/água recuperam fome e sede.
- **Uma vez por dia:** cada casa rende bens uma vez por dia do jogo; no dia seguinte os itens voltam.
- **Interiores variados:** móveis, paredes, sofá, cama, tapete e piso (madeira ou cerâmica) mudam de casa para casa.
- **Salvamento seguro:** se você salvar dentro de uma casa, ao continuar o jogo você reaparece na porta, do lado de fora.

## Roubo, procurado e cadeia (v0.4 — desativado na v0.9)

- **Roubo:** pegar bens dentro das casas conta como roubo e aumenta o nível de **procurado** (dinheiro +45%, lanche ou água +22%).
- **Procurado:** a barra vermelha no canto da tela mostra o nível atual e esfria sozinha com o tempo enquanto você não é pego.
- **Cadeia:** se o procurado chegar a 100%, a polícia é acionada, você é levado para a cela da delegacia e fica preso por alguns segundos.
- **Consequência:** ao sair da cadeia você paga uma multa de até R$ 30, o procurado volta a 0% e o relógio avança 5 horas.
- **Delegacia:** fica na quadra central da cidade, com viatura, giroflex e uma conversa com o policial para consultar seu nível de procurado.
- **Sem violência:** a cadeia é uma consequência pacífica do roubo; não há armas nem combate.

## Katana e peixes (v0.6)

- **Katana equipada:** o personagem já começa com uma katana na mão direita, visível durante o jogo.
- **Só peixes:** o golpe de katana (`F`) atinge apenas os peixes da Praia do Sol. NPCs, moradores e o próprio jogador não sofrem nenhum efeito — não existe combate no jogo.
- **Como pescar:** vá até a beira do mar, na Praia do Sol (lado leste da cidade), e aperte `F` perto de um cardume. Um golpe pode pegar até 3 peixes.
- **Recompensa:** cada peixe pego recupera 8% de fome e entra na contagem do HUD (🐟).
- **Peixes voltam:** depois de alguns segundos, novos peixes reaparecem na beira da praia.
- **Salvamento:** a quantidade de peixes pescados fica salva junto com o progresso.

## Delegacia visitável (v0.5)

- **Entrar:** aproxime-se da porta da delegacia na quadra central e aperte `E`.
- **Recepção:** o interior tem balcão de atendimento, policial de plantão, sala de espera, bebedouro e plantas.
- **Conversa:** fale com o policial para consultar o nível de procurado e entender como a cadeia funciona.
- **Celas:** dá para olhar o corredor de celas atrás das grades e ler o cartaz de procurados.
- **Sair:** aperte `E` na porta de saída para voltar para a rua, no mesmo lugar de onde entrou.
- **Salvamento seguro:** se salvar dentro da delegacia, ao continuar o jogo você reaparece do lado de fora.

- **Carro pessoal (v0.8):** o carro vermelho fica estacionado na rua em frente ao apartamento. Aperte `E` perto dele para entrar, `W` para acelerar, `S` para frear/engatar a ré, `A`/`D` para curvar e `E` para descer.
- **Faróis automáticos:** à noite os faróis e lanternas do carro acendem sozinhos, com feixe de luz no asfalto.
- **Ônibus da cidade (v0.7):** são 9 pontos espalhados pela cidade. Em qualquer ponto, aperte `E`, escolha o destino e pague a tarifa de R$ 4,00; a viagem avança o relógio conforme a distância.
- **Carro e salvamento:** a posição e a direção do carro ficam salvas. Ao continuar o jogo, você reaparece ao lado dele.

## Gráficos realistas (v0.2)

A parte visual foi refeita para ficar o mais próximo possível de "vida real" dentro das limitações de gráficos procedurais (sem texturas ou modelos externos):

- **Iluminação por ambiente (IBL):** reflexos reais de céu e sol em vidros, carros, água e asfalto molhado.
- **Pós-processamento:** oclusão ambiente (GTAO), bloom, tone mapping ACES, SMAA e **graduação de cor cinematográfica** (contraste, saturação, sombras frias, luzes quentes, vinheta e grão de filme).
- **Céu atmosférico:** brilho e halo do sol, lua com halo, névoa no horizonte e nuvens que mudam com a chuva.
- **Chuva realista:** asfalto molhado e reflexivo, poças com ondulação animada, calçadas e guias escurecidas pela água.
- **Materiais:** mapas de relevo (bump) em asfalto, calçada, concreto, areia e grama; maior nitidez (anisotropia) nas texturas.
- **Cidade detalhada:** meios-fios, tampas de bueiro, postes de energia com fios, ar-condicionado nas fachadas, caixas d'água, carros estacionados com colisão.
- **Carros:** carroceria arredondada com pintura *clearcoat*, vidros escuros, rodas texturizadas, faróis e lanternas que acendem à noite e feixe de luz no chão.
- **Personagens:** rosto com olhos, sobrancelhas, nariz, boca, orelhas, cinto e sapatos mais detalhados.
- **Mar:** ondas com relevo animado e faixa de espuma na beira da praia.
- **Qualidade adaptativa:** se o computador não segurar o ritmo, o jogo reduz efeitos automaticamente para manter a jogabilidade.

## O que já funciona (v0.1)

- Personagem em terceira pessoa: andar, correr, pular, câmera com mouse e colisão.
- Apartamento pequeno mobiliado: cama, geladeira, pia, chuveiro, TV, mesa e banheiro.
- Apartamento mobiliado e acessível (junto com a Mansão Aurora comprável); casas dos moradores ficam fechadas.
- Cidade brasileira fictícia com ruas, calçadas, casas, prédios, mercado, restaurante, loja de roupas, cinema, academia, praça, parque com campo de futebol e praia com mar.
- 23 NPCs (moradores com rotas e personagens fixos com diálogos) e trânsito com 10 carros.
- Ciclo de dia e noite com janelas acesas, postes, sol, lua e estrelas.
- Clima dinâmico com chuva.
- Necessidades: **fome, sede, sono, higiene, diversão, socialização e energia**.
- Dinheiro, compras no mercado, refeição no restaurante, cinema, roupas, treino, futebol e descanso.
- Trabalho no mercado com salário, XP, nível, duração e intervalo entre turnos.
- Banco, extrato, aluguel, contas da casa e dívida no celular.
- Inventário com usar, equipar e colocar decoração.
- Bicicleta: montar, pedalar, frear, curvar e descer.
- Carro pessoal: entrar, acelerar, frear, ré, curvar, faróis noturnos e descer.
- HUD com relógio, dia, dinheiro, necessidades e minimapa.
- Salvamento automático no navegador (`localStorage`), menu de pausa e guia de controles.

## Controles

| Tecla | Ação |
| --- | --- |
| `W` `A` `S` `D` | andar |
| `Shift` | correr |
| `Espaço` | pular |
| `E` | interagir / conversar / entrar e sair do carro / descer da bicicleta |
| `Tab` | abrir o celular: banco, inventário, perfil e contas |
| `W` `A` `S` `D` (no carro) | acelerar, curvar, frear e engatar a ré |
| Mouse | girar a câmera |
| Roda do mouse | aproximar/afastar a câmera |
| `1`–`9` | comprar item no mercado e na loja |
| `Esc` | pausar / fechar menus |

## Como rodar localmente

O jogo usa módulos ES e importa o Three.js por CDN, então **não abra o `index.html` com dois cliques** (`file://` bloqueia módulos). Suba um servidor estático na pasta do projeto.

Sem Node ou Python? Use o servidor em PowerShell incluído:

```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1
```

Depois abra `http://localhost:8080/`.

Também funciona com qualquer servidor estático, por exemplo `npx serve .`.

Requisitos: navegador moderno com WebGL 2 e internet (o Three.js vem de `cdn.jsdelivr.net`).

## Estrutura do projeto

```
index.html                 telas, HUD, modais e import map do Three.js
styles.css                 interface completa
serve.ps1                  servidor local em PowerShell (porta 8080)
src/
  main.js                  inicialização e tratamento de erro fatal
  config.js                constantes de cidade, tempo, necessidades, jogador e bike
  utils.js                 matemática, colisão AABB, dinheiro e utilitários
  core/
    game.js                orquestrador: loop, câmera, interações, economia, save/load
    ui.js                  HUD, diálogos, mercado, celular, criador, pausa e minimapa
  entities/
    human.js               construtor do personagem humanoide
    player.js              movimentação, pulo, colisão e animação do jogador
    npc.js                 rotas, diálogos e animação dos moradores
    traffic.js             carros e rotas de trânsito
    bike.js                modelo e física da bicicleta
  systems/
    economy.js             itens, roupas, traits, empregos, efeitos e aparência
    inventory.js           pilhas de itens: adicionar, remover, contar e listar
  world/
    city.js                cidade, apartamento, lojas, praia e mobiliário urbano
    interior.js            interiores mobiliados das casas, porta de saída e bens
    jail.js                cela da delegacia para quem é preso por roubo
    policeInterior.js      recepção visitável da delegacia, policial e celas
    fish.js                cardumes da praia e detecção do golpe de katana
    sky.js                 ciclo de dia/noite, sol, lua, estrelas e nuvens
    weather.js             chuva e ciclo de clima
    environment.js         mapa de ambiente/reflexos (IBL) gerado em tempo real
    postfx.js              GTAO, bloom, graduação de cor, SMAA e qualidade adaptativa
    textures.js            texturas procedurais em canvas (sem assets externos)
docs/
  ROADMAP.md               próximas etapas planejadas
```

## Save

O progresso fica em `localStorage` na chave `wordbrasil.save.v1` (formato **v2**) e é salvo automaticamente a cada 20 segundos, ao pausar, ao fechar a aba e no botão 💾 do celular. Saves antigos do formato v1 são migrados ao carregar. Para começar de novo, use **Novo jogo** no menu de pausa (pede confirmação).

## O que este jogo não terá

Por decisão de escopo, **não** haverá armas, tiros, violência armada, combate com armas, namoro ou relacionamentos amorosos. O foco é vida cotidiana, liberdade e exploração.

## Próximos passos

Veja [docs/ROADMAP.md](docs/ROADMAP.md) para o plano de evolução: veículos, imóveis melhores, decoração, mais empregos, cidade maior, rotinas de NPCs e otimização.

---

Feito com Three.js r0.169 · sem build · sem assets externos além da CDN.
