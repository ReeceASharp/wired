import {
  AutoModel,
  AutoProcessor,
  PreTrainedModel,
  Processor,
} from '@huggingface/transformers';

export class BaseModel {
  modelId: string;

  model!: PreTrainedModel;
  processor!: Processor;

  constructor(modelId: string) {
    this.modelId = modelId;
  }

  static async build(modelId: string): Promise<BaseModel> {
    const bm = new BaseModel(modelId);

    bm.model = await AutoModel.from_pretrained(bm.modelId, {
      device: 'webgpu',
      dtype: 'auto',
    });
    bm.processor = await AutoProcessor.from_pretrained(bm.modelId);

    return bm;
  }
}
