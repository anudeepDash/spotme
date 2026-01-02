import cv2
import numpy as np
import onnxruntime
import os
import requests

class FaceEngine:
    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.models_dir = os.path.join(base_dir, "models", "buffalo_l")
        
        self.det_model_path = os.path.join(self.models_dir, "det_10g.onnx")
        self.rec_model_path = os.path.join(self.models_dir, "w600k_r50.onnx")

        providers = ['CPUExecutionProvider']
        
        try:
            # Load Detection (SCRFD)
            self.det_session = onnxruntime.InferenceSession(self.det_model_path, providers=providers)
            self.input_shape = (640, 640) # Standard input for det_10g
            
            # Load Recognition (ArcFace)
            self.rec_session = onnxruntime.InferenceSession(self.rec_model_path, providers=providers)
            
            self.models_loaded = True
            print("ONNX Models (SCRFD + ArcFace) loaded successfully.")
        except Exception as e:
            print(f"Failed to load ONNX models: {e}")
            self.models_loaded = False

    def preprocess(self, img):
        return cv2.resize(img, self.input_shape)
    
    def _read_image(self, path: str):
        """Reads image from local path or URL."""
        if path.startswith("http://") or path.startswith("https://"):
            try:
                resp = requests.get(path, timeout=10)
                resp.raise_for_status()
                arr = np.asarray(bytearray(resp.content), dtype=np.uint8)
                img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
                return img
            except Exception as e:
                print(f"Error downloading image {path}: {e}")
                return None
        return cv2.imread(path)

    def distance2bbox(self, points, distance, max_shape=None):
        x1 = points[:, 0] - distance[:, 0]
        y1 = points[:, 1] - distance[:, 1]
        x2 = points[:, 0] + distance[:, 2]
        y2 = points[:, 1] + distance[:, 3]
        if max_shape is not None:
            x1 = np.minimum(np.maximum(x1, 0), max_shape[1])
            y1 = np.minimum(np.maximum(y1, 0), max_shape[0])
            x2 = np.minimum(np.maximum(x2, 0), max_shape[1])
            y2 = np.minimum(np.maximum(y2, 0), max_shape[0])
        return np.stack([x1, y1, x2, y2], axis=-1)

    def distance2kps(self, points, distance, max_shape=None):
        preds = []
        for i in range(0, distance.shape[1], 2):
            px = points[:, i%2] + distance[:, i]
            py = points[:, i%2+1] + distance[:, i+1]
            if max_shape is not None:
                px = np.minimum(np.maximum(px, 0), max_shape[1])
                py = np.minimum(np.maximum(py, 0), max_shape[0])
            preds.append(px)
            preds.append(py)
        return np.stack(preds, axis=-1).reshape((-1, 5, 2))

    def detect(self, img, threshold=0.5, input_size=(640, 640)):
        # SCRFD Inference
        im_ratio = float(img.shape[0]) / img.shape[1]
        model_ratio = float(input_size[1]) / input_size[0]
        if im_ratio > model_ratio:
            new_height = input_size[1]
            new_width = int(new_height / im_ratio)
        else:
            new_width = input_size[0]
            new_height = int(new_width * im_ratio)
            
        det_scale = float(new_height) / img.shape[0]
        resized_img = cv2.resize(img, (new_width, new_height))
        
        # Pad to 640x640
        det_img = np.zeros((input_size[1], input_size[0], 3), dtype=np.uint8)
        det_img[:new_height, :new_width, :] = resized_img
        
        blob = cv2.dnn.blobFromImage(det_img, 1.0/128.0, input_size, (127.5, 127.5, 127.5), swapRB=True)
        
        # Run
        net_outs = self.det_session.run(None, {self.det_session.get_inputs()[0].name: blob[0][None,:,:,:]})

        # Post-Process (Simplified for 3 strides: 8, 16, 32)
        input_height = det_img.shape[0]
        input_width = det_img.shape[1]
        fmc = 2 # Buffalo_L uses 2 anchors per cell
        center_cache = {}
        scores_list = []
        bboxes_list = []
        kps_list = []
        
        strides = [8, 16, 32]
        for idx, stride in enumerate(strides):
            scores = net_outs[idx].flatten() # Flatten [N, 1] to [N]
            bbox_preds = net_outs[idx + len(strides)] * stride
            kps_preds = net_outs[idx + len(strides) * 2] * stride
            
            height = input_height // stride
            width = input_width // stride
            key = (height, width, stride)
            
            if key in center_cache:
                anchor_centers = center_cache[key]
            else:
                anchor_centers = np.stack(np.mgrid[:height, :width][::-1], axis=-1).astype(np.float32)
                anchor_centers = (anchor_centers * stride).reshape((-1, 2))
                if fmc > 1:
                    anchor_centers = np.stack([anchor_centers]*fmc, axis=1).reshape((-1, 2))
                center_cache[key] = anchor_centers
            
            # Use flattened scores
            pos_inds = np.where(scores >= threshold)[0]
            bboxes = self.distance2bbox(anchor_centers, bbox_preds)
            pos_scores = scores[pos_inds]
            pos_bboxes = bboxes[pos_inds]
            pos_kps = self.distance2kps(anchor_centers, kps_preds)
            pos_kps = pos_kps[pos_inds]
            
            scores_list.append(pos_scores)
            bboxes_list.append(pos_bboxes)
            kps_list.append(pos_kps)
            
        if not scores_list or len(np.concatenate(scores_list)) == 0:
            return [], [], []

        scores = np.concatenate(scores_list)
        bboxes = np.vstack(bboxes_list)
        kps = np.vstack(kps_list)
        
        # Scale back
        bboxes /= det_scale
        kps /= det_scale
        
        # NMS
        # Using OpenCV NMS
        keep = cv2.dnn.NMSBoxes(bboxes.tolist(), scores.flatten().tolist(), threshold, 0.4)
        if len(keep) > 0:
            indices = np.array(keep).flatten()
            return bboxes[indices], kps[indices], scores[indices]
        return [], [], []

    def norm_crop(self, img, landmark, image_size=112):
        # Standard ArcFace 5-point alignment
        src = np.array([
            [38.2946, 51.6963],
            [73.5318, 51.6963],
            [56.0252, 71.7366],
            [41.5493, 92.3655],
            [70.7299, 92.3655] ], dtype=np.float32)
        
        dst = landmark.astype(np.float32)
        tform = cv2.estimateAffinePartial2D(dst, src)[0]
        if tform is None:
            return cv2.resize(img, (image_size, image_size))
        warped = cv2.warpAffine(img, tform, (image_size, image_size))
        return warped

    def get_embedding(self, image_path: str, flip=False):
        if not self.models_loaded:
            return None

        img = self._read_image(image_path)
        if img is None:
            return None

        if flip:
            img = cv2.flip(img, 1)

        # 1. Detect with SCRFD
        bboxes, kps, scores = self.detect(img, threshold=0.5)
        
        if len(bboxes) == 0:
            return None
            
        # Get largest face for standard "get_embedding" (used for selfies)
        areas = (bboxes[:, 2] - bboxes[:, 0]) * (bboxes[:, 3] - bboxes[:, 1])
        max_idx = np.argmax(areas)
        best_kps = kps[max_idx]
        
        # 2. Align & Crop
        aligned_face = self.norm_crop(img, best_kps)
        
        # 3. Recognition (ArcFace)
        embedding = self._get_embedding_from_aligned(aligned_face)
        return embedding

    def get_all_embeddings(self, image_path: str):
        """Extract embeddings for ALL faces in a photo (for gallery indexing)."""
        if not self.models_loaded:
            return []

        img = self._read_image(image_path)
        if img is None:
            return []

        bboxes, kps, scores = self.detect(img, threshold=0.5)
        if len(bboxes) == 0:
            return []

        embeddings = []
        for i in range(len(bboxes)):
            aligned_face = self.norm_crop(img, kps[i])
            emb = self._get_embedding_from_aligned(aligned_face)
            if emb is not None:
                embeddings.append(emb)
        return embeddings

    def _get_embedding_from_aligned(self, aligned_face):
        aligned_face = cv2.resize(aligned_face, (112, 112))
        aligned_face = cv2.cvtColor(aligned_face, cv2.COLOR_BGR2RGB)
        aligned_face = np.transpose(aligned_face, (2, 0, 1))
        aligned_face = np.expand_dims(aligned_face, axis=0).astype(np.float32)
        aligned_face = (aligned_face - 127.5) / 128.0 # Standard InsightFace norm
        
        input_name = self.rec_session.get_inputs()[0].name
        embedding = self.rec_session.run(None, {input_name: aligned_face})[0]
        embedding = embedding.flatten()
        
        # L2 Normalize
        norm = np.linalg.norm(embedding)
        if norm > 0:
            embedding /= norm
        return embedding

    def compute_similarity(self, embed1, embed2):
        if embed1 is None or embed2 is None:
            return 0.0
        # For L2 normalized vectors, dot product = cosine similarity
        return np.dot(embed1, embed2)

    def match_against_refs(self, target_embedding, reference_embeddings):
        """
        Check if target matches ANY of the reference embeddings.
        Returns the BEST score among all references.
        """
        if target_embedding is None or not reference_embeddings:
            return 0.0
        
        max_score = 0.0
        for ref_emb in reference_embeddings:
            score = self.compute_similarity(target_embedding, ref_emb)
            if score > max_score:
                max_score = score
        return max_score

# Global instance
face_engine = FaceEngine()
