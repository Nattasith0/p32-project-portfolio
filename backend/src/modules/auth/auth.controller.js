// เมื่อเปิดโปรไฟล์ session ของหน้าเว็บได้เวอร์ชันรูปจากฐานข้อมูลในคำขอเดียวกับชื่อ ไม่แยกแหล่งข้อมูล
export function createGetCurrentUser({ profileRepository } = {}) {
    return async function getCurrentUser(request, response) {
        // request.auth มาจาก middleware ที่ตรวจ session แล้ว
        const { userId, username, displayName } = request.auth
        const user = { userId, username, displayName }
        if (profileRepository !== undefined) user.avatarVersion = await profileRepository.getAvatarVersion(userId)

        return response.status(200).json({ user })
    }
}
