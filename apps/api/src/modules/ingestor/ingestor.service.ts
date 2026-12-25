import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import { ContentNotReviewedError, IngestStudy, ProgressAtRiskError, StudyFileError } from '@chess-openings/domain'
import { CatalogCache } from '../../infrastructure/catalog.cache'
import { PgnParserService } from '../../infrastructure/services/pgn-parser.service'
import { EngineService } from '../../infrastructure/services/engine.service'
import { CoachService } from '../../infrastructure/services/coach.service'
import { LichessImporterService } from '../../infrastructure/services/lichess-importer.service'
import { PrismaContentRepository } from '../../infrastructure/repositories/prisma-content.repository'
import type { IngestStudyDto } from './dto/ingest-study.dto'

@Injectable()
export class IngestorService {
  constructor(
    private readonly pgnParser: PgnParserService,
    private readonly engineService: EngineService,
    private readonly coachService: CoachService,
    private readonly lichessImporter: LichessImporterService,
    private readonly contentRepo: PrismaContentRepository,
    private readonly catalog: CatalogCache,
  ) {}

  async ingestStudy(dto: IngestStudyDto): Promise<{ id: string; name: string }> {
    const pgn = await this.lichessImporter.getStudyPgn(dto.url)

    const useCase = new IngestStudy(
      this.pgnParser,
      this.engineService,
      this.coachService,
      this.contentRepo,
    )

    try {
      return await useCase.execute(pgn, {
        openingName: dto.openingName,
        chapterLimit: dto.chapterLimit,
        specificChapter: dto.specificChapter,
        styleTags: dto.styleTags,
        useAuthorComments: dto.useAuthorComments,
        authored: dto.authored,
      })
    } catch (error) {
      // Unreviewed content is the admin's to fix, not a server failure.
      if (error instanceof ContentNotReviewedError) {
        throw new BadRequestException({ message: error.message, pending: error.pending.slice(0, 20) })
      }
      if (error instanceof StudyFileError) {
        throw new BadRequestException({ message: 'O estudo tem posições ou lances impossíveis. Nada foi importado.', pending: error.problems.slice(0, 20) })
      }
      if (error instanceof ProgressAtRiskError) {
        throw new ConflictException(`${error.message} Atualize o curso no lugar, pelo terminal (lessons:update-in-place).`)
      }
      throw error
    } finally {
      // Also after a failure: part of the study may have been written.
      this.catalog.clear()
    }
  }
}
