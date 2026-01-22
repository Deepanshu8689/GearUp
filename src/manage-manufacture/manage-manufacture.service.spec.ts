import { Test, TestingModule } from '@nestjs/testing';
import { ManageManufactureService } from './manage-manufacture.service';

describe('ManageManufactureService', () => {
  let service: ManageManufactureService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ManageManufactureService],
    }).compile();

    service = module.get<ManageManufactureService>(ManageManufactureService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
