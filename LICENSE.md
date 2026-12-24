> **PROPOSAL, NOT IN FORCE.** While this notice is here, nobody is granted any licence by this file
> or by the "license" fields of the packages. All rights are reserved. The licence starts only when
> the copyright holder removes this notice from the `main` branch.

# Licence

Copyright 2026 Casa Philidor.

This repository holds parts under different terms.

## Free software: GNU GPL, version 3 or later

The program code of the website, in:

- `apps/web`
- `packages/domain`

You may copy, study, change and share it under the terms of the GNU General Public License, version 3
or (at your option) any later version, as published by the Free Software Foundation. It comes with no
warranty. Full text: [`apps/web/public/licencas/gpl-3.0.txt`](apps/web/public/licencas/gpl-3.0.txt).

The site is built together with Chessground, the board made by Lichess, which is under the same
licence. That is why this part has it.

## Not licensed: all rights reserved

Even where they sit inside the two folders above, these are works of their own, not program code. No
permission to copy, change or share them is given:

- course texts and lines: `content/`, and every lesson the site serves from its database;
- texts of the interface, the legal pages and the e-mails: `apps/web/src/i18n/messages/`,
  `apps/web/src/i18n/legal-pages.ts`, and the text tables in `packages/domain/src/entities/`;
- the glossary: `packages/domain/src/glossary/glossary.pt.ts`, `glossary.en.ts`, `glossary.es.ts`;
- the questions and results of the style quiz: `packages/domain/src/entities/StyleQuiz.ts`,
  `apps/web/src/i18n/messages/quiz.ts`;
- the logo, icons and brand drawings: `apps/web/public/brand/`, `apps/web/public/icon-*.png`,
  `apps/web/src/app/icon.svg`, `apple-icon.png`, `favicon.ico`,
  `apps/web/src/components/ui/brand-paths.ts`;
- everything outside the two folders: `apps/api`, `tools`, `prisma`, `docs`.

To run a changed copy of the site, put your own texts and drawings in their place. Chess moves,
positions and results are facts and are not claimed.

The name and logo "Casa Philidor" are not licensed as trademarks (GPL-3.0, section 7(e)).

## Work of others

Libraries, fonts, the "cburnett" pieces, Stockfish and the Lichess databases keep their own licences.
They are listed at `/licencas` on the site.
