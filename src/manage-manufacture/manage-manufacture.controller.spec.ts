import { Test, TestingModule } from '@nestjs/testing';
import { ManageManufactureController } from './manage-manufacture.controller';
import { ManageManufactureService } from './manage-manufacture.service';

describe('ManageManufactureController', () => {
  let controller: ManageManufactureController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ManageManufactureController],
      providers: [ManageManufactureService],
    }).compile();

    controller = module.get<ManageManufactureController>(ManageManufactureController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
