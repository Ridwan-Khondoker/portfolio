-- CreateTable
CREATE TABLE "RestockVisit" (
    "id" TEXT NOT NULL,
    "machineId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,
    "userEmail" TEXT,
    "note" TEXT,

    CONSTRAINT "RestockVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RestockVisit_machineId_at_idx" ON "RestockVisit"("machineId", "at");

-- AddForeignKey
ALTER TABLE "RestockVisit" ADD CONSTRAINT "RestockVisit_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
