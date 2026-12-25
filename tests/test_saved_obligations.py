
from config import Config
from backend.services.database_service import DatabaseService

database = DatabaseService(Config.DATABASE_PATH)

document_id = "fce4cb04-4ed9-41b8-9f1c-df4302c2c8aa"

document = database.get_document(document_id)
obligations = database.get_obligations(document_id)

print("\nDOCUMENT FOUND:", document is not None)
print("DOCUMENT TITLE:", document["document_title"] if document else None)

print("\nSAVED OBLIGATIONS:", len(obligations))

for index, obligation in enumerate(obligations, start=1):
    print(f"\nTASK {index}")
    print("ID:", obligation["obligation_id"])
    print("Title:", obligation["title"])
    print("Deadline:", obligation["deadline"])
    print("Priority:", obligation["effective_priority"])
    print("Urgency:", obligation["urgency"])
    print("Status:", obligation["status"])
    print("Evidence:", obligation["source_evidence"])
