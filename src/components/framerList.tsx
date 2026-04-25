import React, { useCallback, useEffect, useRef, useState } from 'react'
import './framerList.scss'
import Search from './search.tsx'
import VideoSettings from './videoSettings.tsx'
import Button from './button.tsx'
import { SelectedVideo } from '@types/index.tsx'

interface FramerListProps {
	setFetching: (fetching: boolean) => void
	selectedVideo: SelectedVideo | null
	setSelectedVideo: (video: SelectedVideo | null) => void
	setAiModel: (model: any) => void
	setScale: (scale: number) => void
	aiModel: any
	scale: number
}

const FramerList: React.FC<FramerListProps> = ({ setAiModel, setScale, aiModel, scale, setFetching, selectedVideo, setSelectedVideo }) => {
	const [videos, setVideos] = useState<SelectedVideo[]>([])
	const [filterText, setFilterText] = useState<string>('')
	const [statusMessage, setStatusMessage] = useState<string>('')
	const [errorMessage, setErrorMessage] = useState<string>('')
	const [uploading, setUploading] = useState<boolean>(false)
	const [deleting, setDeleting] = useState<boolean>(false)
	const fileInputRef = useRef<HTMLInputElement>(null)

	const loadVideos = useCallback(async (showLoader = false): Promise<void> => {
		if (showLoader) {
			setFetching(true)
		}

		const serverUrl = process.env?.REACT_APP_SERVER_URL

		try {
			const response = await fetch(`${serverUrl}/videos?thumbnail=true`)
			const data: SelectedVideo[] = await response.json()
			setVideos(data)
			if (selectedVideo && !data.some((video) => video.video_id === selectedVideo.video_id)) {
				setSelectedVideo(null)
			}
		} catch (err) {
			console.error(err)
		} finally {
			if (showLoader) {
				setFetching(false)
			}
		}
	}, [selectedVideo, setFetching, setSelectedVideo])

	useEffect(() => {
		loadVideos(true)
	}, [loadVideos])

	useEffect(() => {
		if (!videos.some((video) => ['pending', 'processing'].includes(video.status))) {
			return
		}

		const timeoutId = window.setTimeout(() => {
			loadVideos()
		}, 3000)

		return () => window.clearTimeout(timeoutId)
	}, [loadVideos, videos])

	const formatDate = (dateString: string): string => {
		const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' }
		const timeOptions: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
		const date = new Date(dateString)
		return `${date.toLocaleDateString(undefined, options)} ${date.toLocaleTimeString(undefined, timeOptions)}`
	}

	const formatStatus = (status: string): string => status.charAt(0).toUpperCase() + status.slice(1)

	const onSearch = (text: string) => setFilterText(text)

	const resetMessages = (): void => {
		setStatusMessage('')
		setErrorMessage('')
	}

	const triggerUpload = (): void => {
		resetMessages()
		fileInputRef.current?.click()
	}

	const handleUploadVideo = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
		const selectedFile = event.target.files?.[0]
		if (!selectedFile) {
			return
		}

		resetMessages()
		setUploading(true)

		const serverUrl = process.env?.REACT_APP_SERVER_URL
		const formData = new FormData()
		const fallbackName = selectedFile.name.replace(/\.[^.]+$/, '') || 'uploaded-video'
		formData.append('video', selectedFile)
		formData.append('video_name', fallbackName)

		try {
			const response = await fetch(`${serverUrl}/videos/upload`, {
				method: 'POST',
				body: formData,
			})

			if (!response.ok) {
				const errorDetail = await response.text()
				throw new Error(errorDetail || 'Failed to upload video')
			}

			const createdVideo: SelectedVideo = await response.json()
			setVideos((prevVideos) => [createdVideo, ...prevVideos.filter((video) => video.video_id !== createdVideo.video_id)])
			setStatusMessage('Video upload started. It will become selectable when processing finishes.')
		} catch (error) {
			console.error(error)
			setErrorMessage(error instanceof Error ? error.message : 'Failed to upload video')
		} finally {
			event.target.value = ''
			setUploading(false)
			loadVideos()
		}
	}

	const handleDeleteVideo = async (): Promise<void> => {
		if (!selectedVideo) {
			return
		}

		resetMessages()

		if (!window.confirm(`Delete "${selectedVideo.video_name}"?`)) {
			return
		}

		setDeleting(true)
		const serverUrl = process.env?.REACT_APP_SERVER_URL

		try {
			const response = await fetch(`${serverUrl}/videos/${selectedVideo.video_id}`, {
				method: 'DELETE',
			})

			if (!response.ok) {
				const errorDetail = await response.text()
				throw new Error(errorDetail || 'Failed to delete video')
			}

			setVideos((prevVideos) => prevVideos.filter((video) => video.video_id !== selectedVideo.video_id))
			setSelectedVideo(null)
			setStatusMessage('Video deleted.')
		} catch (error) {
			console.error(error)
			setErrorMessage(error instanceof Error ? error.message : 'Failed to delete video')
		} finally {
			setDeleting(false)
		}
	}

	return (
		<div className="frames">
			<div className="frames__content">
				<input ref={fileInputRef} type="file" accept=".mp4,.avi,.mov,.mkv,video/*" className="hidden" onChange={handleUploadVideo} />
				<Search onSearch={onSearch} value={filterText} />
				<VideoSettings setAiModel={setAiModel} setScale={setScale} aiModel={aiModel} scale={scale} onSearch={onSearch} value={filterText} />
				<div className="frames__actions">
					<Button text="Add Video" onClick={triggerUpload} loading={uploading} disabled={deleting} />
					<Button
						text="Delete"
						type="danger"
						onClick={handleDeleteVideo}
						loading={deleting}
						disabled={!selectedVideo || uploading}
					/>
				</div>
				{statusMessage && <div className="rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">{statusMessage}</div>}
				{errorMessage && <div className="rounded-lg border border-red-700/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">{errorMessage}</div>}

				{videos
					.filter((v) => v.video_name.toLowerCase().includes(filterText.toLowerCase()))
					.map((v, index) => (
						<div
							key={`frames-${index}`}
							className={`content-item ${v.video_id === selectedVideo?.video_id ? 'selected' : ''} ${v.status !== 'ready' ? 'content-item--disabled' : ''}`}
							onClick={() => v.status === 'ready' && setSelectedVideo(v)}
						>
							{v.thumbnail?.image_base64 ? (
								<img src={`data:image/webp;base64,${v.thumbnail.image_base64}`} alt="video" />
							) : (
								<div className="content-item__placeholder">No preview</div>
							)}
							<div>
								<div>Video Name: {v.video_name}</div>
								<div>Created Date: {formatDate(v.created_at)}</div>
								<div>Status: {formatStatus(v.status)}</div>
							</div>
						</div>
					))}
			</div>
		</div>
	)
}

export default FramerList
