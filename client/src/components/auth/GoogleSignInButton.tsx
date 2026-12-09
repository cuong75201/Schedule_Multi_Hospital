import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import { useNavigate } from 'react-router';
import { useAuth } from '@/context/Auth.context';
import useCallApi from '@/hook/useCallApi';
import { tokenStorage } from '@/libs/api';
import { loginWithGoogle } from '@/service/AuthService';

interface GoogleSignInButtonProps {
  onNotice: (message: string) => void;
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
}

export function GoogleSignInButton({ onNotice, text = 'signin_with' }: GoogleSignInButtonProps) {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { execute } = useCallApi({ showErrorToast: false });
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  if (!clientId) {
    return (
      <button
        type="button"
        onClick={() => onNotice('Chưa cấu hình VITE_GOOGLE_CLIENT_ID cho đăng nhập Google.')}
        className="inline-flex w-full items-center justify-center gap-gutter-sm rounded-md border border-outline-variant bg-surface-container-low px-gutter-lg py-2.5 font-label text-label-lg text-on-surface-variant"
      >
        Đăng nhập bằng Google (chưa cấu hình)
      </button>
    );
  }

  const handleSuccess = async (credentialResponse: CredentialResponse) => {
    const idToken = credentialResponse.credential;
    if (!idToken) {
      onNotice('Không nhận được mã xác thực từ Google.');
      return;
    }

    onNotice('');
    const response = await execute(() => loginWithGoogle(idToken));
    if (!response) return;

    if ('failed' in response) {
      if (response.status_code === 0) {
        onNotice('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
        return;
      }
      onNotice(response.message ?? 'Đăng nhập Google thất bại.');
      return;
    }

    if (response.result?.authenticated && response.result.token) {
      tokenStorage.set(response.result.token);
      await refreshUser();
      void navigate('/portal');
      return;
    }

    onNotice('Không thể xác thực tài khoản Google.');
  };

  return (
    <div className="flex w-full justify-center">
      <GoogleLogin
        onSuccess={(res) => {
          void handleSuccess(res);
        }}
        onError={() => onNotice('Đăng nhập bằng Google thất bại hoặc đã bị hủy.')}
        text={text}
        shape="rectangular"
        theme="outline"
        size="large"
        width="360"
      />
    </div>
  );
}
