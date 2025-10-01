import { RawImage } from '@huggingface/transformers';

import { BaseModel } from '@transformer/baseModel';

type KeyPoint = {
  x: number;
  y: number;
  visibility: number;
  label: string;
};

type ModelOutputRow = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  score: number;
  keypoints: KeyPoint[];
};

export class PoseExtractor {
  baseModel!: BaseModel;

  threshold: number = 0.3;
  iouThreshold: number = 0.5;

  keypointLabels!: string[];

  constructor(baseModel: BaseModel) {
    this.baseModel = baseModel;
  }

  static async build(modelId: string): Promise<PoseExtractor> {
    const bm = await BaseModel.build(modelId);
    return new PoseExtractor(bm);
  }

  async process(image: RawImage): Promise<ModelOutputRow[]> {
    /**
     * Take in an image and give back an array of matched points
     *
     * NOTE: {'pixel_values', 'output0'} are quantized values that the model expects to see. It is specifically indexing into these values, changing variable names will cause errors
     */

    const rawResults = await this.run(image);
    const filteredResults = await this.filter(rawResults);

    return filteredResults;
  }

  private async filter(
    rawResults: ModelOutputRow[]
  ): Promise<ModelOutputRow[]> {
    const filteredResults: ModelOutputRow[] = [];

    for (const result of rawResults) {
      let isDuplicate = false;
      let duplicateIndex = -1;
      let maxIoU = 0;

      for (let i = 0; i < filteredResults.length; ++i) {
        const filteredResult = filteredResults[i];
        const iou = calculateIoU(result, filteredResult);
        if (iou > this.iouThreshold) {
          isDuplicate = true;
          if (iou > maxIoU) {
            maxIoU = iou;
            duplicateIndex = i;
          }
        }
      }
      if (!isDuplicate) {
        filteredResults.push(result);
      } else if (
        duplicateIndex !== -1 &&
        result.score > filteredResults[duplicateIndex].score
      ) {
        filteredResults[duplicateIndex] = result;
      }
    }

    return filteredResults;
  }

  private async run(image: RawImage): Promise<ModelOutputRow[]> {
    /**
     * Runs the model and generates a raw list of detections
     *
     * Applying the model creates a Tensor of shape [ 8400, 56 ]:
     * - 8400 potential detections
     * - 56 parameters for each box:
     * - 4 for the bounding box dimensions (x-center, y-center, width, height)
     * - 1 for the confidence score
     * - 17 * 3 = 51 for the pose keypoints: 17 labels, each with (x, y, visibilitiy)
     */
    // performance.mark('processor-run-start')
    const { pixel_values } = await this.baseModel.processor(image);
    // performance.mark('processor-run-end')
    const { output0 } = await this.baseModel.model({ images: pixel_values });
    // console.log(output0[0])
    const permuted = output0[0].transpose(1, 0);
    const data = await permuted.data;

    // Calculate the values needed to convert coordinates back to the original pictures scale
    const [scaledHeight, scaledWidth] = pixel_values.dims.slice(-2);
    const heightScalar = (1 / scaledHeight) * image.height;
    const widthScalar = (1 / scaledWidth) * image.width;

    // Pull out the keypointLabels from the tensor
    // @ts-expect-error TS2339
    this.keypointLabels = this.baseModel.model.config.id2label;

    const results: ModelOutputRow[] = [];

    // [8400, 56]
    const [rows, cols] = permuted.dims;
    for (let i = 0; i < rows; i++) {
      const offset = i * cols;
      const xCenter = data[offset];
      const yCenter = data[offset + 1];
      const width = data[offset + 2];
      const height = data[offset + 3];
      const score = data[offset + 4];

      if (score < this.threshold) continue;

      // Grab the rest of the columnn
      const keypoints = data.slice(offset + 5, offset + cols);

      // Use each dimensions scalars to get back to the original pixels on the image
      const { startX, startY, endX, endY } = toBoundingBox(
        xCenter,
        yCenter,
        width,
        height,
        widthScalar,
        heightScalar
      );

      results.push({
        startX,
        startY,
        endX,
        endY,
        score,
        keypoints: parseKeypoints(
          keypoints,
          heightScalar,
          widthScalar,
          this.keypointLabels
        ),
      });
    }
    return results;
  }
}

function toBoundingBox(
  xCenter: number,
  yCenter: number,
  width: number,
  height: number,
  widthScalar: number,
  heightScalar: number
) {
  const halfW = (width / 2) * widthScalar;
  const halfH = (height / 2) * heightScalar;

  return {
    startX: xCenter * widthScalar - halfW,
    startY: yCenter * heightScalar - halfH,
    endX: xCenter * widthScalar + halfW,
    endY: yCenter * heightScalar + halfH,
  };
}

function parseKeypoints(
  keyPoints: number[],
  heightScalar: number,
  widthScalar: number,
  keypointLabels: string[]
): KeyPoint[] {
  const parsedPoints: KeyPoint[] = [];

  // 17 labels, with each containing 2D coordinates + a pseudo 3D via visbility, but we also attach the label name onto the point
  // using a static list from the models config
  for (let i = 0; i < keypointLabels.length; i++) {
    const [x, y, v] = keyPoints.slice(i * 3, (i + 1) * 3);
    parsedPoints.push({
      x: x * widthScalar,
      y: y * heightScalar,
      visibility: v,
      label: keypointLabels[i],
    });
  }

  return parsedPoints;
}

function calculateIoU(rowA: ModelOutputRow, rowB: ModelOutputRow): number {
  const xOverlap = Math.max(
    0,
    Math.min(rowA.endX, rowB.endX) - Math.max(rowA.startX, rowB.startX)
  );
  const yOverlap = Math.max(
    0,
    Math.min(rowA.endY, rowB.endY) - Math.max(rowA.startY, rowB.startY)
  );
  const overlapArea = xOverlap * yOverlap;

  const boundingBoxA = (rowA.endX - rowA.startX) * (rowA.endY - rowA.startY);
  const boundingBoxB = (rowB.endX - rowB.startX) * (rowB.endY - rowB.startY);
  const unionArea = boundingBoxA + boundingBoxB - overlapArea;

  return overlapArea / unionArea;
}
