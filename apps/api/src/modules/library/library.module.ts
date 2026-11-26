import { Module } from '@nestjs/common';
import { LibraryController } from './library.controller';
import { LibraryAdminController } from './library-admin.controller';
import { LibraryService } from './library.service';
import { LibraryAdminService } from './library-admin.service';

/** Biblioteca de estudos: colecções, estudos/edições, unidades e leituras diárias. */
@Module({
  controllers: [LibraryController, LibraryAdminController],
  providers: [LibraryService, LibraryAdminService],
})
export class LibraryModule {}
