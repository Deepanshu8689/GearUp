import { Logger } from "@nestjs/common";
import { Model, Types } from "mongoose";
import { UsersType } from "src/auth/role/user.role";
import { DocumentResource, DocumentSidesRequired, DocumentStatus, DocumentTypes } from "src/documents-type/schema/document-type.schema";

const seed_data = [
    {
        name: "Police Verification",
        description: "Police verification document",
    },
    {
        name: "AADHAR Card",
        description: "Aadhar identity proof",
    },
    {
        name: "Vehicle Insurance",
        description: "Vehicle insurance document",
    },
    {
        name: "Driving License (DL)",
        description: "Driving license front and back",
    },
    {
        name: "PAN Card",
        description: "PAN card front and back",
    },
    {
        name: "RTA Card",
        description: "Regional Transport Authority card",
    },
];

const logger = new Logger("DocumentSeeder");

export async function seedDocumentData(
  DocumentModel: Model<DocumentTypes>,
  admin_id: string,
) {
  const count = await DocumentModel.countDocuments();
  if (count === 0) {
    logger.log(' Seeding document data...');

    const payload = seed_data.map((element) => ({
      name: element.name,
      description: element.description,
      sides_required: DocumentSidesRequired.FRONTSIDE,
      resource: DocumentResource.DRIVER,
      status: DocumentStatus.ACTIVE,
      added_by: UsersType.admin,
      created_by: null,
    }));

    await DocumentModel.insertMany(payload);

    logger.log(' Document data seeded.');
  } else {
    logger.warn(' Documents already exist. Skipping seed.');
  }
}
