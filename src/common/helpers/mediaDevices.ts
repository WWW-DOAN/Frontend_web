export function requireMediaDevices(): MediaDevices {
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    const localUrl = new URL(window.location.href);
    localUrl.hostname = "localhost";
    throw new Error(
      `Trình duyệt chỉ cho phép dùng micro/camera trên HTTPS hoặc localhost. Trên máy chạy ứng dụng, hãy mở ${localUrl.origin}; thiết bị khác cần HTTPS.`,
    );
  }
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Trình duyệt chưa hỗ trợ truy cập micro/camera. Hãy dùng Chrome hoặc Edge mới nhất và cho phép truy cập thiết bị.");
  }
  return navigator.mediaDevices;
}
