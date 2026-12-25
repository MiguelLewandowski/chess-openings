import type { Locale } from './locales'

// The privacy and terms pages. They describe what the code does today, nothing more: a change in
// what is stored, for how long or who receives it changes these texts in the same pull request.
//
// The owner still has to complete this before selling anything: the law asks for the name, the
// document and the address of who is responsible. Until then the page names the house and the
// contact address, and that is a known gap.

export const LEGAL_UPDATED = '2026-12-25'

export interface LegalSection {
  title: string
  // {contact}, {privacy}, {licenses} and {settings} become links.
  text: string[]
  items?: { name: string; text: string }[]
}

// By the section's address on the page (#cookies), in the order they are read.
export type LegalSections = Record<string, LegalSection>

export interface LegalPages {
  updated: string
  privacy: {
    title: string
    sections: LegalSections
    cookies: {
      name: string
      use: string
      life: string
      uses: Record<'session' | 'locale' | 'theme' | 'sidebar' | 'boardSize' | 'reviewedToday' | 'dayDone' | 'knowsMoves' | 'skipRules', string>
      lives: Record<'session' | 'year' | 'midnight' | 'day', string>
    }
  }
  terms: { title: string; sections: LegalSections }
}

const pt: LegalPages = {
  updated: 'Texto de {date}.',
  privacy: {
    title: 'Privacidade',
    sections: {
      resumo: {
        title: 'Em resumo',
        text: ['Guardamos o que é preciso para você estudar e voltar de onde parou. Não vendemos dados, não mostramos anúncios e não usamos rastreador de outras empresas.'],
      },
      responsavel: {
        title: 'Quem cuida dos seus dados',
        text: ['A Casa Philidor. Para qualquer assunto sobre os seus dados, escreva para {contact}.'],
      },
      dados: {
        title: 'O que guardamos e por quê',
        text: [],
        items: [
          { name: 'Conta', text: 'nome, e-mail e senha embaralhada, para você entrar. Não conseguimos ler a sua senha. Quem entra como visitante não informa nada disso, e guardamos só a data da última visita.' },
          { name: 'Estudo', text: 'lições, lances que escaparam, revisões, puzzles, partidas contra o computador, tempo de prática e o resultado do quiz de estilo. É com isso que o site sabe o que você deve rever e quando.' },
          { name: 'Suas partidas de outros sites', text: 'só quando você informa o seu usuário da Lichess ou do Chess.com. Lemos partidas públicas, que ficam alguns minutos na memória do servidor. Se você treinar os seus erros, guardamos de cada um a posição, o lance que você jogou, o lance certo e o link da partida. O usuário consultado aparece no endereço da página do diagnóstico.' },
          { name: 'Uso do site, sem ligação com a conta', text: 'contamos por dia as visitas, de onde elas vieram (busca, YouTube, link direto e outros), quem jogou a lição da página inicial até o fim, quem viu um diagnóstico, quem abriu a página de um curso e quem tocou em Comprar. No lugar do seu endereço de internet fica um código, e o segredo que o gerou é apagado depois que o dia acaba.' },
          { name: 'Uso do site, ligado à conta', text: 'o dia do cadastro, as lições que você abriu e os dias em que terminou o que tinha para estudar. Serve para saber quais lições funcionam.' },
          { name: 'Pedidos e códigos de curso', text: 'a abertura que você pediu, com a cor e o idioma, e os cursos que você liberou com um código. No pedido fica a sua conta ou, sem conta, um código do dia, feito como o das visitas, para não contar duas vezes.' },
          { name: 'Compra de curso', text: 'quando você compra um curso na loja do autor, a loja nos manda o número do pedido, o produto e o seu e-mail, para entregarmos o código. O pagamento e os dados do cartão ficam na loja. Quando você compra aqui, o pagamento é na página da Stripe, e guardamos o número do pagamento, o curso, o valor, a data, o seu e-mail e o país do cartão. O número do cartão nunca chega até nós. Se a compra for devolvida, apagamos o e-mail do pedido.' },
          { name: 'Segurança', text: 'a empresa que hospeda o site registra o endereço de internet e as páginas abertas. Quando algo quebra, o nosso registro de erros guarda a página e o número interno da conta.' },
        ],
      },
      emails: {
        title: 'E-mails',
        text: ['Mandamos três tipos: o link para trocar a senha, quando você pede; o aviso de uma compra, com o curso ou com o dinheiro de volta; e o lembrete de revisão, no máximo um por dia. O lembrete só vai para quem pediu; nas contas criadas até 24 de dezembro de 2026, ele nasceu ligado. Você desliga no perfil ou com um clique no próprio e-mail, e ele para sozinho depois de uma semana sem estudo.'],
      },
      base: {
        title: 'Por que a lei permite',
        text: ['Conta, estudo e entrega do curso comprado: para prestar o serviço que você pediu. Lembretes: porque você pediu. Contagem de uso, pedidos de curso, segurança e o lembrete das contas antigas: interesse legítimo, com o mínimo de dados. Você pode se opor a esses usos.'],
      },
      prazo: {
        title: 'Por quanto tempo',
        text: [
          'O que está ligado à sua conta fica enquanto ela existir. Se você apagar a conta no perfil, tudo some na hora; de uma compra ficam só o número, o curso, o valor, a data e o país, para as contas da casa. A conta de visitante é apagada, com tudo o que tinha, 30 dias depois da sua última visita.',
          'O pedido de senha nova fica 7 dias, e o registro de que mandamos um lembrete, 90. A lista do que quebrou no site também fica 90 dias, e não diz com quem aconteceu. Se a loja avisar a compra de um produto que ainda não abre um curso aqui, o e-mail do pedido espera até 7 dias e é apagado.',
          'As contagens de visita não têm prazo, porque já não levam a uma pessoa. Antes de mudanças grandes copiamos o banco de dados, e o que for apagado pode continuar nessas cópias por algum tempo.',
        ],
      },
      terceiros: {
        title: 'Quem mais recebe',
        text: [
          'A Railway hospeda o site e o banco de dados. A Zoho entrega os e-mails. A Lichess e o Chess.com recebem o nome de usuário que você pede para consultar. O autor de um curso recebe quantos códigos foram usados e quantas pessoas estudaram o curso no mês, sem nome nem e-mail, e grupos com menos de 5 pessoas não são contados para ele. Ninguém recebe os seus dados para fazer anúncio, e nenhum dado seu é enviado a uma inteligência artificial, fora a pergunta ao assistente do curso.',
          'Quando você pergunta ao assistente do curso, a Anthropic, dos Estados Unidos, recebe a pergunta, a posição, os lances e trechos das aulas, sem o seu nome nem e-mail, para a inteligência artificial dela escrever a resposta. Guardamos a pergunta por 90 dias, sem ligação com a sua conta, para o autor saber o que explicar melhor.',
          'Quando você compra um curso aqui, a Stripe recebe o e-mail e o número interno da sua conta e o curso escolhido. O cartão e o endereço de cobrança, com o país, você escreve na página dela. Ela fica nos Estados Unidos e guarda esses dados pelas regras dela.',
          'Quando você abre o vídeo de uma aula dentro da lição, ele vem do YouTube ou do Vimeo. Só nesse momento esse site recebe o seu endereço de internet e pode usar os cookies dele.',
          'O contrato da Railway diz que o processamento principal é nos Estados Unidos. Por isso os seus dados podem ficar fora do Brasil.',
        ],
      },
      cookies: {
        title: 'Cookies',
        text: [
          'Usamos só os nossos, para o site funcionar. Se você apagar, ele volta ao padrão e pede que você entre de novo.',
          'O navegador também guarda no seu aparelho algumas escolhas, como som e notação, a partida em andamento, o relógio de foco, o estilo do quiz e o último usuário de xadrez que você consultou.',
        ],
      },
      direitos: {
        title: 'Seus direitos',
        text: ['Nos {settings} você baixa os seus dados e apaga a sua conta na hora. Para corrigir um dado, se opor a um uso ou pedir explicação, escreva para {contact} com o e-mail da sua conta. Respondemos em até 15 dias. Se não resolver, você pode procurar a ANPD, o órgão que fiscaliza a lei de dados no Brasil.'],
      },
      menores: {
        title: 'Crianças e adolescentes',
        text: ['O site não tem chat, anúncio nem perfil público. Se você é responsável por um menor e quer ver ou apagar os dados dele, escreva para {contact}.'],
      },
      mudancas: {
        title: 'Mudanças',
        text: ['Quando este texto mudar, a data do começo muda junto.'],
      },
    },
    cookies: {
      name: 'Nome',
      use: 'Para que serve',
      life: 'Quanto dura',
      uses: {
        session: 'Manter você na sua conta',
        locale: 'Lembrar o idioma',
        theme: 'Lembrar claro ou escuro',
        sidebar: 'Lembrar se o menu está recolhido',
        boardSize: 'Lembrar o tamanho do tabuleiro',
        reviewedToday: 'Contar as revisões que você já fez hoje',
        dayDone: 'Não repetir a página de dia concluído',
        knowsMoves: 'Lembrar que você já sabe mover as peças',
        skipRules: 'Lembrar que você pulou as regras na trilha',
      },
      lives: {
        session: '7 dias desde a última visita; 30 para visitante',
        year: '1 ano',
        midnight: 'Até meia-noite',
        day: '1 dia',
      },
    },
  },
  terms: {
    title: 'Termos de uso',
    sections: {
      'o-que-e': {
        title: 'O que é',
        text: ['A Casa Philidor é um site para estudar xadrez: cursos, revisão, puzzles e partidas contra o computador. Contato: {contact}.'],
      },
      conta: {
        title: 'Sua conta',
        text: [
          'Use um e-mail seu e cuide da sua senha. O que guardamos está em {privacy}.',
          'A conta de visitante serve para experimentar. Ela abre só no navegador em que nasceu, e é apagada 30 dias depois da última visita. Quem cria uma conta leva junto o que fez como visitante.',
        ],
      },
      preco: {
        title: 'Quanto custa',
        text: [
          'Os cursos livres não custam nada. Se um curso for pago, a página dele mostra quem vende. Quando é o autor, a compra acontece no site dele, com as regras dele. Quando é a Casa Philidor, você paga em dólar, na página da Stripe.',
          'O curso comprado ou liberado com um código fica na sua conta. Se a compra for devolvida ou contestada no banco, ele sai dela.',
          'Na pré-venda, você compra um curso que ainda está sendo feito. A página diz, antes de você pagar, em que dia ele chega e até quando vale o preço menor. Se o curso não for feito, devolvemos o valor inteiro para o mesmo cartão, sem você precisar pedir.',
          'Ainda não vendemos para todos os países. Se o cartão for de um país onde não vendemos, ou se você pagar duas vezes pelo mesmo curso, o dinheiro volta inteiro. Para pedir a devolução de uma compra, escreva para {contact}.',
        ],
      },
      licoes: {
        title: 'Como as lições são feitas',
        text: ['Os textos dos cursos da casa são escritos com ajuda de inteligência artificial. Um programa de xadrez ajuda a escolher e a conferir os lances. Ainda assim pode haver erro. Se achar um, use "Avisar erro", dentro de "Ver mais" na lição.'],
      },
      autoria: {
        title: 'O que é nosso e o que é seu',
        text: ['Os textos, o nome e a marca são da Casa Philidor ou do autor do curso. Use à vontade para estudar, mas não republique nem revenda. O site também usa programas de outras pessoas, cada um com a sua licença: veja {licenses}. O seu estudo é seu.'],
      },
      'nao-pode': {
        title: 'O que não pode',
        text: ['Atacar o site, burlar o acesso a um curso pago, sobrecarregar o serviço com robôs ou usar os dados de outra pessoa para prejudicá-la.'],
      },
      garantia: {
        title: 'Sem promessa de rating',
        text: ['Estudar ajuda, mas não garantimos resultado nem que o site funcione sem pausa. Nada aqui tira os direitos que a lei dá a você como consumidor.'],
      },
      mudancas: {
        title: 'Mudanças e lei',
        text: ['Quando estes termos mudarem, a data do começo muda junto. Vale a lei brasileira, sem tirar a proteção que a lei do país onde você mora dá a você.'],
      },
    },
  },
}

const en: LegalPages = {
  updated: 'Text of {date}.',
  privacy: {
    title: 'Privacy',
    sections: {
      resumo: {
        title: 'In short',
        text: ['We keep what is needed for you to study and pick up where you left off. We do not sell data, show ads or use trackers from other companies.'],
      },
      responsavel: {
        title: 'Who looks after your data',
        text: ['Casa Philidor. For anything about your data, write to {contact}.'],
      },
      dados: {
        title: 'What we keep and why',
        text: [],
        items: [
          { name: 'Account', text: 'name, e-mail and a scrambled password, so you can log in. We cannot read your password. A guest gives none of this, and we keep only the date of their last visit.' },
          { name: 'Study', text: 'lessons, moves you missed, reviews, puzzles, games against the computer, practice time and the result of the style quiz. This is how the site knows what you should review and when.' },
          { name: 'Your games on other sites', text: 'only when you give us your Lichess or Chess.com username. We read public games, which stay in the server memory for a few minutes. If you train your mistakes, we keep for each one the position, the move you played, the right move and the link to the game. The username you look up shows in the address of the diagnosis page.' },
          { name: 'Site use, not linked to an account', text: 'each day we count visits, where they came from (search, YouTube, direct link and others), who played the home page lesson to the end, who saw a diagnosis, who opened the page of a course and who tapped Buy. Instead of your internet address we keep a code, and the secret that made it is deleted once the day is over.' },
          { name: 'Site use, linked to your account', text: 'the day you signed up, the lessons you opened and the days you finished what you had to study. It tells us which lessons work.' },
          { name: 'Course requests and codes', text: 'the opening you asked for, with the colour and the language, and the courses you unlocked with a code. A request keeps your account or, without one, a code of the day, made like the one for visits, so it is not counted twice.' },
          { name: 'Course purchase', text: 'when you buy a course in the author\'s shop, the shop sends us the order number, the product and your e-mail, so we can deliver the code. The payment and the card details stay with the shop. When you buy here, you pay on Stripe\'s page, and we keep the payment number, the course, the amount, the date, your e-mail and the country of the card. The card number never reaches us. If the purchase is refunded, we delete the e-mail from the order.' },
          { name: 'Security', text: 'the company that hosts the site logs the internet address and the pages opened. When something breaks, our error log keeps the page and the internal number of the account.' },
        ],
      },
      emails: {
        title: 'E-mails',
        text: ['We send three kinds: the link to change your password, when you ask for it; the notice of a purchase, with the course or with your money back; and the review reminder, one a day at most. The reminder only goes to those who asked for it; in accounts created up to 24 December 2026 it came switched on. You can switch it off in your profile or with one click in the e-mail itself, and it stops by itself after a week without study.'],
      },
      base: {
        title: 'Why the law allows it',
        text: ['Account, study and delivery of a purchased course: to provide the service you asked for. Reminders: because you asked. Usage counts, course requests, security and the reminder of older accounts: legitimate interest, with as little data as possible. You may object to these uses.'],
      },
      prazo: {
        title: 'For how long',
        text: [
          'What is linked to your account stays while the account exists. If you delete the account in your profile, everything goes at once; of a purchase only the number, the course, the amount, the date and the country stay, for the accounts of the house. A guest account is deleted, with all it had, 30 days after your last visit.',
          'A request for a new password stays 7 days, and the record that we sent a reminder, 90. The list of what broke on the site also stays 90 days, and does not say who it happened to. If the shop tells us about a product that does not open a course here yet, the e-mail of that order waits up to 7 days and is deleted.',
          'Visit counts have no time limit, because they no longer lead to a person. Before big changes we copy the database, and what is deleted may remain in those copies for some time.',
        ],
      },
      terceiros: {
        title: 'Who else receives it',
        text: [
          'Railway hosts the site and the database. Zoho delivers the e-mails. Lichess and Chess.com receive the username you ask us to look up. The author of a course receives how many codes were used and how many people studied it in the month, without names or e-mails, and groups under 5 people are not counted for them. Nobody receives your data for advertising, and none of your data is sent to an artificial intelligence, except a question to the course assistant.',
          'When you ask the course assistant, Anthropic, in the United States, receives the question, the position, the moves and excerpts of the classes, without your name or e-mail, so that its artificial intelligence can write the answer. We keep the question for 90 days, not linked to your account, so the author knows what to explain better.',
          'When you buy a course here, Stripe receives the e-mail and the internal number of your account and the course you chose. You type the card and the billing address, with the country, on its own page. Stripe is in the United States and keeps these data under its own rules.',
          'When you open a teacher’s video inside a lesson, it comes from YouTube or Vimeo. Only then does that site receive your internet address, and it may use its own cookies.',
          'The Railway contract says its main processing is in the United States, so your data may be stored outside Brazil.',
        ],
      },
      cookies: {
        title: 'Cookies',
        text: [
          'We only use our own, to make the site work. If you delete them, it goes back to its defaults and asks you to log in again.',
          'The browser also keeps some choices on your device, such as sound and notation, the game under way, the focus timer, the quiz style and the last chess username you looked up.',
        ],
      },
      direitos: {
        title: 'Your rights',
        text: ['In your {settings} you can download your data and delete your account at once. To correct something, object to a use or ask for an explanation, write to {contact} from the e-mail of your account. We answer within 15 days. If that does not solve it, you can go to the ANPD, the Brazilian data protection authority.'],
      },
      menores: {
        title: 'Children and teenagers',
        text: ['The site has no chat, ads or public profile. If you are responsible for a minor and want to see or delete their data, write to {contact}.'],
      },
      mudancas: {
        title: 'Changes',
        text: ['When this text changes, the date at the top changes with it.'],
      },
    },
    cookies: {
      name: 'Name',
      use: 'What it is for',
      life: 'How long it lasts',
      uses: {
        session: 'Keeps you logged in',
        locale: 'Remembers the language',
        theme: 'Remembers light or dark',
        sidebar: 'Remembers whether the menu is collapsed',
        boardSize: 'Remembers the size of the board',
        reviewedToday: 'Counts the reviews you already did today',
        dayDone: 'Avoids repeating the page that closes the day',
        knowsMoves: 'Remembers that you know how the pieces move',
        skipRules: 'Remembers that you skipped the rules on the trail',
      },
      lives: {
        session: '7 days since the last visit; 30 for a guest',
        year: '1 year',
        midnight: 'Until midnight',
        day: '1 day',
      },
    },
  },
  terms: {
    title: 'Terms of use',
    sections: {
      'o-que-e': {
        title: 'What it is',
        text: ['Casa Philidor is a site for studying chess: courses, reviews, puzzles and games against the computer. Contact: {contact}.'],
      },
      conta: {
        title: 'Your account',
        text: [
          'Use an e-mail of your own and look after your password. What we keep is explained in {privacy}.',
          'A guest account is for trying the site. It opens only in the browser where it began, and is deleted 30 days after the last visit. Whoever creates an account brings along what they did as a guest.',
        ],
      },
      preco: {
        title: 'What it costs',
        text: [
          'Free courses cost nothing. If a course is paid, its page shows who sells it. When it is the author, the purchase happens on their site, under their rules. When it is Casa Philidor, you pay in US dollars, on Stripe\'s page.',
          'A course you bought or unlocked with a code stays in your account. If the purchase is refunded, or disputed with your bank, it leaves it.',
          'In a presale you buy a course that is still being made. Before you pay, the page says on which day it arrives and until when the lower price is good. If the course is not made, we return the full amount to the same card, without you having to ask.',
          'We do not sell to every country yet. If your card is from a country we do not sell to, or if you pay twice for the same course, all the money goes back. To ask for a refund, write to {contact}.',
        ],
      },
      licoes: {
        title: 'How the lessons are made',
        text: ['The texts of the house courses are written with the help of artificial intelligence. A chess program helps choose and check the moves. There may still be mistakes. If you find one, use "Report a mistake", inside "See more" in the lesson.'],
      },
      autoria: {
        title: 'What is ours and what is yours',
        text: ['The texts, the name and the brand belong to Casa Philidor or to the author of the course. Use them freely to study, but do not republish or resell them. The site also uses programs made by others, each under its own licence: see {licenses}. Your study is yours.'],
      },
      'nao-pode': {
        title: 'What is not allowed',
        text: ['Attacking the site, getting around the access to a paid course, overloading the service with robots or using someone else\'s data to harm them.'],
      },
      garantia: {
        title: 'No rating promise',
        text: ['Studying helps, but we do not guarantee results or that the site will run without a break. Nothing here takes away the rights the law gives you as a consumer.'],
      },
      mudancas: {
        title: 'Changes and law',
        text: ['When these terms change, the date at the top changes with them. Brazilian law applies, without taking away the protection given by the law of the country where you live.'],
      },
    },
  },
}

const es: LegalPages = {
  updated: 'Texto del {date}.',
  privacy: {
    title: 'Privacidad',
    sections: {
      resumo: {
        title: 'En resumen',
        text: ['Guardamos lo necesario para que estudies y sigas donde lo dejaste. No vendemos datos, no mostramos anuncios y no usamos rastreadores de otras empresas.'],
      },
      responsavel: {
        title: 'Quién cuida tus datos',
        text: ['Casa Philidor. Para cualquier asunto sobre tus datos, escribe a {contact}.'],
      },
      dados: {
        title: 'Qué guardamos y por qué',
        text: [],
        items: [
          { name: 'Cuenta', text: 'nombre, correo y contraseña cifrada, para que puedas entrar. No podemos leer tu contraseña. Quien entra como invitado no da nada de esto, y guardamos solo la fecha de su última visita.' },
          { name: 'Estudio', text: 'lecciones, jugadas que se te escaparon, repasos, puzzles, partidas contra el ordenador, tiempo de práctica y el resultado del quiz de estilo. Así el sitio sabe qué debes repasar y cuándo.' },
          { name: 'Tus partidas de otros sitios', text: 'solo cuando nos das tu usuario de Lichess o de Chess.com. Leemos partidas públicas, que quedan unos minutos en la memoria del servidor. Si entrenas tus errores, guardamos de cada uno la posición, la jugada que hiciste, la jugada correcta y el enlace de la partida. El usuario consultado aparece en la dirección de la página del diagnóstico.' },
          { name: 'Uso del sitio, sin relación con la cuenta', text: 'contamos por día las visitas, de dónde vinieron (buscador, YouTube, enlace directo y otros), quién jugó hasta el final la lección de la página de inicio, quién vio un diagnóstico, quién abrió la página de un curso y quién tocó Comprar. En lugar de tu dirección de internet queda un código, y el secreto que lo generó se borra cuando termina el día.' },
          { name: 'Uso del sitio, unido a la cuenta', text: 'el día del registro, las lecciones que abriste y los días en que terminaste lo que tenías para estudiar. Sirve para saber qué lecciones funcionan.' },
          { name: 'Pedidos y códigos de curso', text: 'la apertura que pediste, con el color y el idioma, y los cursos que desbloqueaste con un código. En el pedido queda tu cuenta o, sin cuenta, un código del día, hecho como el de las visitas, para no contar dos veces.' },
          { name: 'Compra de curso', text: 'cuando compras un curso en la tienda del autor, la tienda nos envía el número del pedido, el producto y tu correo, para entregarte el código. El pago y los datos de la tarjeta quedan en la tienda. Cuando compras aquí, el pago es en la página de Stripe, y guardamos el número del pago, el curso, el importe, la fecha, tu correo y el país de la tarjeta. El número de la tarjeta nunca llega a nosotros. Si la compra se devuelve, borramos el correo del pedido.' },
          { name: 'Seguridad', text: 'la empresa que aloja el sitio registra la dirección de internet y las páginas abiertas. Cuando algo falla, nuestro registro de errores guarda la página y el número interno de la cuenta.' },
        ],
      },
      emails: {
        title: 'Correos',
        text: ['Enviamos tres tipos: el enlace para cambiar la contraseña, cuando lo pides; el aviso de una compra, con el curso o con tu dinero de vuelta; y el recordatorio de repaso, como máximo uno al día. El recordatorio solo llega a quien lo pidió; en las cuentas creadas hasta el 24 de diciembre de 2026 nació activado. Lo desactivas en el perfil o con un clic en el propio correo, y se detiene solo después de una semana sin estudiar.'],
      },
      base: {
        title: 'Por qué la ley lo permite',
        text: ['Cuenta, estudio y entrega del curso comprado: para prestar el servicio que pediste. Recordatorios: porque los pediste. Conteo de uso, pedidos de curso, seguridad y el recordatorio de las cuentas antiguas: interés legítimo, con el mínimo de datos. Puedes oponerte a estos usos.'],
      },
      prazo: {
        title: 'Por cuánto tiempo',
        text: [
          'Lo que está unido a tu cuenta queda mientras la cuenta exista. Si borras la cuenta en el perfil, todo desaparece al momento; de una compra quedan solo el número, el curso, el importe, la fecha y el país, para las cuentas de la casa. La cuenta de invitado se borra, con todo lo que tenía, 30 días después de tu última visita.',
          'El pedido de contraseña nueva queda 7 días, y el registro de que enviamos un recordatorio, 90. La lista de lo que falló en el sitio también queda 90 días, y no dice a quién le pasó. Si la tienda avisa la compra de un producto que todavía no abre un curso aquí, el correo del pedido espera hasta 7 días y se borra.',
          'Los conteos de visitas no tienen plazo, porque ya no llevan a una persona. Antes de cambios grandes copiamos la base de datos, y lo que se borre puede seguir en esas copias por algún tiempo.',
        ],
      },
      terceiros: {
        title: 'Quién más los recibe',
        text: [
          'Railway aloja el sitio y la base de datos. Zoho entrega los correos. Lichess y Chess.com reciben el nombre de usuario que pides consultar. El autor de un curso recibe cuántos códigos se usaron y cuántas personas lo estudiaron en el mes, sin nombre ni correo, y los grupos de menos de 5 personas no se le cuentan. Nadie recibe tus datos para hacer publicidad, y ningún dato tuyo se envía a una inteligencia artificial, salvo la pregunta al asistente del curso.',
          'Cuando le preguntas al asistente del curso, Anthropic, de Estados Unidos, recibe la pregunta, la posición, las jugadas y fragmentos de las clases, sin tu nombre ni tu correo, para que su inteligencia artificial escriba la respuesta. Guardamos la pregunta 90 días, sin relación con tu cuenta, para que el autor sepa qué explicar mejor.',
          'Cuando compras un curso aquí, Stripe recibe el correo y el número interno de tu cuenta y el curso elegido. La tarjeta y la dirección de cobro, con el país, las escribes en su página. Stripe está en Estados Unidos y guarda esos datos según sus propias reglas.',
          'Cuando abres el video de una clase dentro de la lección, viene de YouTube o de Vimeo. Solo en ese momento ese sitio recibe tu dirección de internet y puede usar sus propias cookies.',
          'El contrato de Railway dice que el procesamiento principal es en Estados Unidos. Por eso tus datos pueden quedar fuera de Brasil.',
        ],
      },
      cookies: {
        title: 'Cookies',
        text: [
          'Usamos solo las nuestras, para que el sitio funcione. Si las borras, vuelve a lo predeterminado y te pide entrar de nuevo.',
          'El navegador también guarda en tu dispositivo algunas elecciones, como sonido y notación, la partida en curso, el reloj de concentración, el estilo del quiz y el último usuario de ajedrez que consultaste.',
        ],
      },
      direitos: {
        title: 'Tus derechos',
        text: ['En tus {settings} descargas tus datos y borras tu cuenta al momento. Para corregir un dato, oponerte a un uso o pedir una explicación, escribe a {contact} desde el correo de tu cuenta. Respondemos en un máximo de 15 días. Si no se resuelve, puedes acudir a la ANPD, la autoridad de protección de datos de Brasil.'],
      },
      menores: {
        title: 'Niños y adolescentes',
        text: ['El sitio no tiene chat, anuncios ni perfil público. Si eres responsable de un menor y quieres ver o borrar sus datos, escribe a {contact}.'],
      },
      mudancas: {
        title: 'Cambios',
        text: ['Cuando este texto cambie, la fecha del comienzo cambia también.'],
      },
    },
    cookies: {
      name: 'Nombre',
      use: 'Para qué sirve',
      life: 'Cuánto dura',
      uses: {
        session: 'Mantenerte en tu cuenta',
        locale: 'Recordar el idioma',
        theme: 'Recordar claro u oscuro',
        sidebar: 'Recordar si el menú está contraído',
        boardSize: 'Recordar el tamaño del tablero',
        reviewedToday: 'Contar los repasos que ya hiciste hoy',
        dayDone: 'No repetir la página de día terminado',
        knowsMoves: 'Recordar que ya sabes mover las piezas',
        skipRules: 'Recordar que saltaste las reglas en la ruta',
      },
      lives: {
        session: '7 días desde la última visita; 30 para un invitado',
        year: '1 año',
        midnight: 'Hasta la medianoche',
        day: '1 día',
      },
    },
  },
  terms: {
    title: 'Términos de uso',
    sections: {
      'o-que-e': {
        title: 'Qué es',
        text: ['Casa Philidor es un sitio para estudiar ajedrez: cursos, repaso, puzzles y partidas contra el ordenador. Contacto: {contact}.'],
      },
      conta: {
        title: 'Tu cuenta',
        text: [
          'Usa un correo tuyo y cuida tu contraseña. Lo que guardamos está en {privacy}.',
          'La cuenta de invitado sirve para probar. Se abre solo en el navegador donde nació, y se borra 30 días después de la última visita. Quien crea una cuenta se lleva lo que hizo como invitado.',
        ],
      },
      preco: {
        title: 'Cuánto cuesta',
        text: [
          'Los cursos libres no cuestan nada. Si un curso es de pago, su página muestra quién lo vende. Cuando es el autor, la compra ocurre en su sitio, con sus reglas. Cuando es Casa Philidor, pagas en dólares, en la página de Stripe.',
          'El curso comprado o desbloqueado con un código queda en tu cuenta. Si la compra se devuelve o se disputa en el banco, sale de ella.',
          'En la preventa compras un curso que todavía se está haciendo. La página dice, antes de que pagues, qué día llega y hasta cuándo vale el precio menor. Si el curso no se hace, devolvemos el importe completo a la misma tarjeta, sin que tengas que pedirlo.',
          'Todavía no vendemos a todos los países. Si tu tarjeta es de un país donde no vendemos, o si pagas dos veces el mismo curso, el dinero vuelve completo. Para pedir la devolución de una compra, escribe a {contact}.',
        ],
      },
      licoes: {
        title: 'Cómo se hacen las lecciones',
        text: ['Los textos de los cursos de la casa se escriben con ayuda de inteligencia artificial. Un programa de ajedrez ayuda a elegir y a revisar las jugadas. Aun así puede haber errores. Si encuentras uno, usa "Avisar de un error", dentro de "Ver más" en la lección.'],
      },
      autoria: {
        title: 'Lo que es nuestro y lo que es tuyo',
        text: ['Los textos, el nombre y la marca son de Casa Philidor o del autor del curso. Úsalos con libertad para estudiar, pero no los republiques ni los revendas. El sitio también usa programas de otras personas, cada uno con su licencia: mira {licenses}. Tu estudio es tuyo.'],
      },
      'nao-pode': {
        title: 'Lo que no se puede',
        text: ['Atacar el sitio, saltarse el acceso a un curso de pago, sobrecargar el servicio con robots o usar los datos de otra persona para perjudicarla.'],
      },
      garantia: {
        title: 'Sin promesa de rating',
        text: ['Estudiar ayuda, pero no garantizamos resultados ni que el sitio funcione sin pausas. Nada aquí quita los derechos que la ley te da como consumidor.'],
      },
      mudancas: {
        title: 'Cambios y ley',
        text: ['Cuando estos términos cambien, la fecha del comienzo cambia también. Se aplica la ley brasileña, sin quitar la protección que te da la ley del país donde vives.'],
      },
    },
  },
}

export const LEGAL_PAGES: Record<Locale, LegalPages> = { pt, en, es }
