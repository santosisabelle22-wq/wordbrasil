# WORDBRASIL — Roadmap

Plano de evolução em etapas pequenas e testáveis. Cada versão deve continuar jogável e sem quebrar o que já funciona.

---

## Diagnóstico do projeto (antes da Etapa 1)

A base já era um simulador 3D funcional em Three.js, mas os sistemas de "vida" estavam rasos e desconectados. Principais achados:

- **Economia só de carteira:** `state.money` era usado em todo lugar (loja, ônibus, restaurante, trabalho), sem banco, extrato, dívida ou cobranças recorrentes.
- **Necessidades limitadas:** apenas fome, sede, sono e higiene. Sem diversão, socialização ou energia, e sem consequência real ao negligenciar.
- **Sem inventário:** comprar no mercado aplicava o efeito na hora; roupas trocavam a camisa direto; não havia itens guardados, equipar ou decorar.
- **Criação de personagem inexistente:** o jogador começava com um visual fixo e sem personalidade.
- **Save frágil:** um único formato (v1) sem inventário, banco, finanças, personagem, profissão, relações ou estado dos NPCs.
- **Interface x dados desalinhados:** HUD, loja e ônibus mostravam apenas a carteira; não havia celular nem histórico.
- **Sem consequência financeira:** o apartamento era gratuito, não havia aluguel, contas nem dívida.
- **Documentação contraditória:** o roadmap listava aluguel, contas de água/luz e felicidade como "fora de escopo", conflitando com o pedido de aprofundar a simulação de vida.

A Etapa 1 corrige esses pontos **sem recriar o jogo**: preserva cidade, controles, visual e todos os sistemas que já funcionavam (carro, ônibus, bike, pesca, delegacia, mansão).

---

## Entregue até a v0.10

- **v0.1** — Personagem em terceira pessoa, apartamento, quarteirão com mercado/restaurante/praça/parque/academia/loja/cinema, praia, NPCs, trânsito, ciclo dia/noite, clima, necessidades básicas, dinheiro, empregos, HUD, save.
- **v0.2** — Gráficos realistas: IBL, pós-processamento (GTAO, bloom, ACES, SMAA, grading), chuva com poças, texturas procedurais, qualidade adaptativa.
- **v0.3** — Casas visitáveis e bens (posteriormente fechadas).
- **v0.4** — Roubo, procurado e cadeia (posteriormente desativado).
- **v0.5** — Delegacia visitável.
- **v0.6** — Katana que só pesca peixes.
- **v0.7** — Ônibus da cidade com 9 pontos e tarifa.
- **v0.8** — Carro pessoal dirigível com faróis noturnos.
- **v0.9** — Casas dos moradores fechadas; só o apartamento é acessível.
- **v0.10** — Mansão Aurora comprável por R$ 500, com interior e área externa completos.

---

## ETAPA 1 — FUNDAMENTOS (v0.11) ✅ concluída

Objetivo: consolidar os sistemas de vida em uma base integrada, sem dados falsos e sem quebrar o que existia.

### Personagem e personalidade

- [x] Criador de personagem em tela cheia após **JOGAR**, com preview 3D ao vivo.
- [x] Nome, tom de pele, cor do cabelo, estilo de cabelo, cor dos olhos, camisa, calça, sapatos e acessório (óculos, boné, brinco, colar).
- [x] Até **2 características de personalidade** (6 disponíveis) que alteram o jogo de verdade.
- [x] Aparência e personalidade salvas e reaplicadas ao carregar.

### Necessidades

- [x] **7 necessidades:** fome, sede, sono, higiene, **diversão**, **socialização** e **energia**.
- [x] Todas avançam com o tempo de jogo e têm barras e avisos no HUD.
- [x] Consequências reais: fome/sede/sono zerados drenam energia, e energia baixa reduz velocidade.
- [x] Fontes de recuperação conectadas: geladeira, pia, chuveiro, cama, TV, academia, futebol, fonte, restaurante, cinema, itens do inventário e conversas.

### Economia integrada

- [x] Carteira (`money`) + conta bancária (`state.bank`) + dívida (`state.debt`).
- [x] Celular (`Tab`) com **Banco**: depósito, saque, valores rápidos e extrato de transações.
- [x] Extrato unificado registrando carteira, banco e dívida (com dia e hora).
- [x] Aluguel do apartamento e contas da casa com vencimento semanal, cobrança automática (banco → carteira → dívida) e pagamento manual adiantado.
- [x] Trait **Organizado** reduz aluguel/contas em 15%; **Criativo** dá +10% de salário.
- [x] HUD, loja, ônibus e celular mostram sempre carteira e banco coerentes.

### Inventário

- [x] Categorias: comida, bebida, roupa, acessório, decoração e outros.
- [x] Cada item tem nome, ícone, descrição, quantidade e categoria.
- [x] Ações reais: **usar** (comida/bebida), **equipar** (roupa/acessório) e **colocar** (decoração em casa).
- [x] Compras no mercado e na loja vão para o inventário em vez de aplicar efeito na hora.
- [x] Itens achados em casas roubadas entram no inventário.

### Profissão e progressão

- [x] Trabalho com salário, XP, nível, número de turnos e intervalo entre turnos.
- [x] Perfil no celular mostra carreira, nível, barra de XP e próximo nível.
- [x] Personalidade influencia salário (Criativo) e conversas (Extrovertido/Tímido).

### Save/load robusto

- [x] Formato **v2** salvando personagem, traits, carteira, banco, dívida, inventário, equipados, transações, necessidades, profissão, relações, residência, decoração, finanças, posição no mundo, dia/hora e estado dos NPCs.
- [x] **Migração automática** de saves v1 antigos (carteira, 4 necessidades, camisa etc.) para v2 sem perder progresso.
- [x] Autosave, salvamento manual (botão no celular), continuar, novo jogo e compatibilidade com saves antigos.
- [x] Decoração colocada e mansão comprada persistem entre sessões.

### Testado em jogo (sem erros de console)

- Criador com preview e traits; banco (depósito/saque/extrato); inventário (usar/equipar/colocar); loja de roupas; mercado; decoração no apartamento; aluguel/contas/dívida; trabalho com XP e level up; restaurante/cinema; conversa com NPC (social/relação); decaimento e consequências das 7 necessidades; save/load; migração v1→v2; novo jogo a partir da pausa; layout responsivo em 390px (sem overflow horizontal).

### Ainda para as próximas etapas

- Mais itens, receitas e lojas; catálogo de móveis maior.
- Áudio e opções gráficas.
- Testes automatizados formais.

---

## ETAPA 2 — Cidade, estabelecimentos e moradia

- Mais lojas e serviços (padaria, farmácia, lanchonete, posto, oficina).
- Shopping com praça de alimentação.
- Imóveis maiores: apartamentos melhores, cobertura e casas; mudança de residência.
- Modo de decoração avançado: mover, girar, trocar e catálogo com preços.
- Armazenamento de móveis e layout salvo por imóvel.

## ETAPA 3 — Social, NPCs e rotinas

- Rotinas de trabalho, casa e lazer por horário.
- Amizade por convivência e diálogos que evoluem (sem romance).
- Pedidos simples: entregar encomenda, encontrar alguém, jogar bola junto.
- Lojas abrem e fecham conforme a hora.

## ETAPA 4 — Carreiras, estudos, bens e bichos

- Mais empregos com escalas e requisitos de nível.
- Cursos e estudos que destravam carreiras melhores.
- Propriedades, veículos e coleções.
- Bichos de estimação com necessidades próprias.

## ETAPA 5 — Calendário, eventos e desempenho

- Calendário com datas e eventos de bairro (feira, show, jogo, festival).
- Clima com transições suaves e efeitos no chão.
- LOD e culling, sombras ajustáveis e opções gráficas.
- Áudio ambiente e acessibilidade (remapeamento, sensibilidade, legendas).
- Otimização para PCs modestos e controles de toque para tablets/celulares.

---

## Escopo permanente (atualizado)

Continua **fora de escopo**:

- Armas de fogo, tiros, violência armada e combate com armas contra pessoas.
- Namoro e relacionamentos amorosos.

Passa a **fazer parte do jogo** (correção do roadmap antigo):

- Aluguel e contas da casa (água/luz) como parte da economia.
- Necessidades de diversão, socialização e energia.
- Personalidade afetando comportamento, conversas, trabalho e finanças.
